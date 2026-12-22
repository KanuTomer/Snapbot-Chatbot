import { isOrgAnalyticsEnabled } from "@/lib/analytics/org-switch";
import { setCachedAnswer } from "@/lib/chat/answer-cache";
import type { ChatPostprocessPayload } from "@/lib/chat/answer";
import { persistChunkRetrievalLog } from "@/lib/chat/retrieval-log";
import { isChatHistoryEnabled } from "@/lib/chat-history/feature-flag";
import { persistChatTurn } from "@/lib/chat-history/persist";
import { runQualificationAnalysis } from "@/lib/qualification/schedule";

export const CHAT_POSTPROCESS_STAGES = [
  "history",
  "cache",
  "retrieval",
  "qualification",
] as const;

export type ChatPostprocessStage =
  (typeof CHAT_POSTPROCESS_STAGES)[number];

export function isChatPostprocessPayload(
  value: unknown
): value is ChatPostprocessPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const payload = value as Partial<ChatPostprocessPayload>;
  return (
    payload.version === 1 &&
    typeof payload.orgId === "string" &&
    typeof payload.question === "string" &&
    Boolean(payload.response) &&
    Array.isArray(payload.chunks)
  );
}

/** Stages that only exist for analytics; the org's switch turns them off. */
const ANALYTICS_STAGES: ReadonlySet<ChatPostprocessStage> = new Set([
  "history",
  "retrieval",
  "qualification",
]);

/**
 * The switch as it was when the turn ran. Jobs queued before the field
 * existed read the org's current setting instead.
 */
export async function postprocessAnalyticsEnabled(
  payload: ChatPostprocessPayload
): Promise<boolean> {
  return payload.analyticsEnabled ?? (await isOrgAnalyticsEnabled(payload.orgId));
}

export function isAnalyticsStage(stage: ChatPostprocessStage): boolean {
  return ANALYTICS_STAGES.has(stage);
}

export async function processChatPostprocessStage(
  stage: ChatPostprocessStage,
  payload: ChatPostprocessPayload
): Promise<void> {
  if (isAnalyticsStage(stage) && !(await postprocessAnalyticsEnabled(payload))) return;
  switch (stage) {
    case "history":
      if (!isChatHistoryEnabled()) return;
      await persistChatTurn({
        requestId: payload.requestId,
        orgId: payload.orgId,
        question: payload.question,
        response: payload.response,
        chunks: payload.chunks,
        history: payload.history,
      });
      return;
    case "cache":
      if (payload.cacheWrite) await setCachedAnswer(payload.cacheWrite);
      return;
    case "retrieval":
      await persistChunkRetrievalLog({
        requestId: payload.requestId,
        orgId: payload.orgId,
        chunks: payload.chunks,
        citations: payload.response.citations,
      });
      return;
    case "qualification":
      await runQualificationAnalysis({
        requestId: payload.requestId,
        orgId: payload.orgId,
        question: payload.question,
        answer: payload.response.answer,
        history: payload.history,
      });
      return;
  }
}
