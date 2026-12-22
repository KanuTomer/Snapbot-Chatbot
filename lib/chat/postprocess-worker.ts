import {
  CHAT_POSTPROCESS_STAGES,
  postprocessAnalyticsEnabled,
  isChatPostprocessPayload,
  processChatPostprocessStage,
  type ChatPostprocessStage,
} from "@/lib/chat/postprocess";
import { isProviderError } from "@/lib/providers/provider-error";
import { callAdminRpc } from "@/lib/supabase/admin-rpc";

const DEFAULT_GEMINI_GENERATION_RPM = 15;
const DEFAULT_QUALIFICATION_QUEUE_PER_MIN = 3;
const QUALIFICATION_SHARE_OF_GENERATION_BUDGET = 0.2;
const MIN_QUALIFICATION_RETRY_SECONDS = 60;

type QueueClaim = {
  msgId: number;
  requestId: string;
  payload: unknown;
  postprocessState?: Record<
    string,
    { status?: "completed" | "failed"; attempts?: number }
  >;
  readCount?: number;
};

function errorClass(error: unknown): string {
  if (isProviderRateLimited(error)) return "provider_rate_limited";
  if (isProviderError(error)) return "provider_failure";
  if (error instanceof Error && error.name) {
    return error.name.replace(/[^a-z0-9_]/gi, "_").toLowerCase().slice(0, 80);
  }
  return "postprocess_error";
}

function positiveEnvInteger(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

/**
 * Reserves most of the shared Gemini generation budget for user-visible chat.
 * Background qualification remains enabled, durable, and eventually retried.
 */
export function getQualificationQueuePerMinute(): number {
  const generationBudget = positiveEnvInteger(
    "GEMINI_GENERATION_RPM",
    DEFAULT_GEMINI_GENERATION_RPM
  );
  const configured = positiveEnvInteger(
    "QUALIFICATION_QUEUE_PER_MIN",
    DEFAULT_QUALIFICATION_QUEUE_PER_MIN
  );
  const maximumBackground = Math.max(
    1,
    Math.floor(generationBudget * QUALIFICATION_SHARE_OF_GENERATION_BUDGET)
  );
  return Math.min(configured, maximumBackground);
}

function providerErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? "");
}

export function isProviderRateLimited(error: unknown): boolean {
  return /\b429\b|resource[_\s-]?exhausted|rate[\s-]?limit|quota(?:\s+(?:exceeded|exhausted))?/i.test(
    providerErrorMessage(error)
  );
}

export function providerRetryAfterSeconds(error: unknown): number {
  const message = providerErrorMessage(error);
  const match = message.match(
    /(?:retry(?:\s+(?:after|in))?|retry[_\s-]?delay)[^\d]{0,24}(\d+(?:\.\d+)?)\s*(?:s|sec(?:ond)?s?)/i
  );
  const seconds = match ? Math.ceil(Number(match[1])) : MIN_QUALIFICATION_RETRY_SECONDS;
  if (!Number.isFinite(seconds)) return MIN_QUALIFICATION_RETRY_SECONDS;
  return Math.max(MIN_QUALIFICATION_RETRY_SECONDS, Math.min(seconds, 3600));
}

async function markStage(
  requestId: string,
  stage: ChatPostprocessStage,
  success: boolean,
  failureClass?: string
): Promise<void> {
  const { error } = await callAdminRpc("mark_chat_postprocess_stage", {
    p_request_id: requestId,
    p_stage: stage,
    p_success: success,
    p_error_class: failureClass ?? null,
  });
  if (error) throw error;
}

async function qualificationAllowed(): Promise<{
  allowed: boolean;
  retryAfterSeconds: number;
}> {
  const limit = getQualificationQueuePerMinute();
  const { data, error } = await callAdminRpc("increment_rate_limit_bucket", {
    p_bucket_key: "provider:gemini:qualification:1m",
    p_window_seconds: 60,
    p_limit: limit,
  });
  if (error) return { allowed: false, retryAfterSeconds: 60 };
  const result = data as {
    allowed?: boolean;
    retry_after_seconds?: number;
  } | null;
  return {
    allowed: result?.allowed !== false,
    retryAfterSeconds: Math.max(
      MIN_QUALIFICATION_RETRY_SECONDS,
      result?.retry_after_seconds ?? MIN_QUALIFICATION_RETRY_SECONDS
    ),
  };
}

async function failClaim(
  claim: QueueClaim,
  failureClass: string,
  retryAfterSeconds = 60
): Promise<boolean> {
  const exponentialDelay = Math.min(
    3600,
    Math.max(retryAfterSeconds, 15 * 2 ** Math.min(claim.readCount ?? 0, 7))
  );
  const { data, error } = await callAdminRpc("fail_chat_postprocess", {
    p_msg_id: claim.msgId,
    p_error_class: failureClass,
    p_retry_delay_seconds: exponentialDelay,
  });
  if (error) throw error;
  const result = data as { failed?: boolean; deadLettered?: boolean } | null;
  if (result?.failed === false) {
    throw new Error("postprocess_failure_not_recorded");
  }
  return result?.deadLettered === true;
}

async function deferClaim(
  claim: QueueClaim,
  reason: "qualification_rate_limited" | "provider_rate_limited",
  retryAfterSeconds: number
): Promise<boolean> {
  const { data, error } = await callAdminRpc("defer_chat_postprocess", {
    p_msg_id: claim.msgId,
    p_reason: reason,
    p_retry_delay_seconds: Math.max(MIN_QUALIFICATION_RETRY_SECONDS, retryAfterSeconds),
  });
  if (error) throw error;
  const result = data as { deferred?: boolean; deadLettered?: boolean } | null;
  if (!result?.deferred && !result?.deadLettered) {
    throw new Error("postprocess_deferral_not_recorded");
  }
  return result?.deadLettered === true;
}

type ClaimOutcome = "completed" | "retry_scheduled" | "dead_lettered";
type ProcessClaimResult = { outcome: ClaimOutcome; stopDrain: boolean };

async function processClaim(claim: QueueClaim): Promise<ProcessClaimResult> {
  if (!isChatPostprocessPayload(claim.payload)) {
    return {
      outcome: (await failClaim(claim, "invalid_postprocess_payload", 3600))
        ? "dead_lettered"
        : "retry_scheduled",
      stopDrain: false,
    };
  }

  for (const stage of CHAT_POSTPROCESS_STAGES) {
    if (claim.postprocessState?.[stage]?.status === "completed") continue;

    // A switched-off org skips qualification, so it must not wait on its rate limit.
    if (stage === "qualification" && (await postprocessAnalyticsEnabled(claim.payload))) {
      const rate = await qualificationAllowed();
      if (!rate.allowed) {
        return {
          outcome: (await deferClaim(
            claim,
            "qualification_rate_limited",
            rate.retryAfterSeconds
          ))
            ? "dead_lettered"
            : "retry_scheduled",
          stopDrain: true,
        };
      }
    }

    try {
      await processChatPostprocessStage(stage, claim.payload);
      await markStage(claim.requestId, stage, true);
    } catch (error) {
      const failureClass = errorClass(error);
      let stageMarkError: unknown;
      try {
        await markStage(claim.requestId, stage, false, failureClass);
      } catch (markError) {
        stageMarkError = markError;
      }
      if (stage === "qualification" && isProviderRateLimited(error)) {
        try {
          const deadLettered = await deferClaim(
            claim,
            "provider_rate_limited",
            providerRetryAfterSeconds(error)
          );
          if (stageMarkError) throw stageMarkError;
          return {
            outcome: deadLettered ? "dead_lettered" : "retry_scheduled",
            stopDrain: true,
          };
        } catch (deferError) {
          if (stageMarkError) throw stageMarkError;
          const deadLettered = await failClaim(
            claim,
            errorClass(deferError),
            MIN_QUALIFICATION_RETRY_SECONDS
          );
          return { outcome: deadLettered ? "dead_lettered" : "retry_scheduled", stopDrain: false };
        }
      }
      const deadLettered = await failClaim(claim, failureClass);
      if (stageMarkError) throw stageMarkError;
      return {
        outcome: deadLettered ? "dead_lettered" : "retry_scheduled",
        stopDrain: false,
      };
    }
  }

  const { error } = await callAdminRpc("ack_chat_postprocess", {
    p_msg_id: claim.msgId,
  });
  if (error) throw error;
  return { outcome: "completed", stopDrain: false };
}

export async function processQueuedChatPostprocess(
  maxMessages = 5
): Promise<{ claimed: number; completed: number; deadLettered: number }> {
  const limit = Math.max(1, Math.min(maxMessages, 25));
  let claimed = 0;
  let completed = 0;
  let deadLettered = 0;

  for (let index = 0; index < limit; index += 1) {
    const { data, error } = await callAdminRpc("claim_chat_postprocess", {
      p_visibility_timeout_seconds: 180,
    });
    if (error) throw error;
    if (!data) break;

    const claim = data as unknown as QueueClaim;
    if (!claim.msgId || !claim.requestId) break;
    claimed += 1;
    const result = await processClaim(claim);
    if (result.outcome === "completed") completed += 1;
    if (result.outcome === "dead_lettered") deadLettered += 1;
    if (result.stopDrain) break;
  }

  return { claimed, completed, deadLettered };
}
