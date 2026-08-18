import { after } from "next/server";

import type { ChatPostprocessPayload } from "@/lib/chat/answer";
import { processQueuedChatPostprocess } from "@/lib/chat/postprocess-worker";
import { decrypt } from "@/lib/crypto/encrypt";
import { ProviderError } from "@/lib/providers/provider-error";
import type { ConversationState } from "@/lib/qualification/conversation-state";
import {
  EMPTY_CONVERSATION_MEMORY,
  buildConversationMemoryUpdate,
  parseConversationMemory,
  type ConversationMemory,
} from "@/lib/chat/conversation-memory";
import { callAdminRpc } from "@/lib/supabase/admin-rpc";
import { toPublicChatCitations } from "@/lib/chat/public-citations";
import type { ChatResponse } from "@/types";

export type ChatPreparationTimings = {
  authorization?: number;
  rateLimit?: number;
  billing?: number;
  modelKey?: number;
  state?: number;
  total?: number;
};

export type ChatRuntimeContext = {
  requestId: string;
  reservationStatus: "created" | "existing";
  billingUserId: string;
  period: string;
  chatModel: string;
  geminiApiKey: string;
  knowledgeRevision: number;
  conversationState: ConversationState;
  conversationMemory: ConversationMemory;
  widgetKeyVersion: number;
  timings: ChatPreparationTimings;
};

type PreparePayload = {
  authorized?: boolean;
  allowed?: boolean;
  reason?: string;
  retryAfterSeconds?: number;
  requestId?: string;
  reservationStatus?: "created" | "existing";
  billingUserId?: string;
  period?: string;
  chatModel?: string;
  encryptedGeminiKey?: string | null;
  knowledgeRevision?: number;
  conversationState?: ConversationState;
  conversationMemory?: ConversationMemory;
  widgetKeyVersion?: number;
  timings?: ChatPreparationTimings;
};

export class ChatPreparationError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly retryAfterSeconds?: number
  ) {
    super(code);
    this.name = "ChatPreparationError";
  }
}

export function parsePreparedWidgetChat(value: unknown): PreparePayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ChatPreparationError("invalid_runtime_context", 500);
  }
  return value as PreparePayload;
}

function preparationStatus(payload: PreparePayload): number {
  if (payload.reason?.startsWith("rate_limit")) return 429;
  if (payload.reason === "session_in_flight") return 409;
  if (
    payload.reason === "invalid_widget" ||
    payload.reason === "invalid_session" ||
    payload.reason === "stale_session"
  ) return 401;
  if (payload.reason === "origin_not_allowed") return 403;
  if (payload.reason === "invalid_request") return 400;
  return 402;
}

function runtimeFromPayload(
  payload: PreparePayload,
  requestId: string
): ChatRuntimeContext {
  if (!payload.authorized || !payload.allowed) {
    throw new ChatPreparationError(
      payload.reason ?? "chat_unavailable",
      preparationStatus(payload),
      payload.retryAfterSeconds
    );
  }
  if (
    !payload.billingUserId ||
    !payload.period ||
    !payload.chatModel ||
    !payload.encryptedGeminiKey ||
    !payload.reservationStatus
  ) {
    throw new ProviderError(
      "gemini",
      "key_resolution",
      new Error("A validated Gemini API key is not configured")
    );
  }
  return {
    requestId: payload.requestId ?? requestId,
    reservationStatus: payload.reservationStatus,
    billingUserId: payload.billingUserId,
    period: payload.period,
    chatModel: payload.chatModel,
    geminiApiKey: decrypt(payload.encryptedGeminiKey),
    knowledgeRevision: payload.knowledgeRevision ?? 1,
    conversationState: payload.conversationState ?? {
      visitorId: null,
      profile: null,
      pendingIntent: null,
      conversationLanguage: null,
      conversationStage: null,
      qualificationIgnoredCount: 0,
      contactPreference: { email: "unknown", phone: "unknown", whatsapp: "unknown", noContact: false },
    },
    conversationMemory: parseConversationMemory(payload.conversationMemory ?? EMPTY_CONVERSATION_MEMORY),
    widgetKeyVersion: payload.widgetKeyVersion ?? 1,
    timings: payload.timings ?? {},
  };
}

export async function prepareWidgetChat(input: {
  requestId: string;
  orgId: string;
  widgetKey: string;
  origin: string;
  widgetKeyVersion?: number | null;
  visitorId?: string | null;
  sessionId?: string | null;
  ipHash: string;
  sessionHash?: string | null;
}): Promise<ChatRuntimeContext> {
  const { data, error } = await callAdminRpc("prepare_widget_chat", {
    p_request_id: input.requestId,
    p_organization_id: input.orgId,
    p_widget_key: input.widgetKey,
    p_origin: input.origin,
    p_widget_key_version: input.widgetKeyVersion ?? null,
    p_visitor_id: input.visitorId ?? null,
    p_session_id: input.sessionId ?? null,
    p_ip_hash: input.ipHash,
    p_session_hash: input.sessionHash ?? null,
    p_org_limit: Number(process.env.API_RATE_LIMIT_ORG_CHAT_PER_MIN ?? 40),
    p_ip_limit: Number(
      process.env.API_RATE_LIMIT_IP_CHAT_PER_MIN ??
        process.env.API_RATE_LIMIT_CHAT_PER_MIN ??
        20,
    ),
    p_session_limit: Number(process.env.API_RATE_LIMIT_SESSION_CHAT_PER_MIN ?? 10),
  });
  if (error) throw new Error(error.message);
  return runtimeFromPayload(parsePreparedWidgetChat(data), input.requestId);
}

export async function prepareDashboardChat(input: {
  requestId: string;
  orgId: string;
  authenticatedUserId: string;
  dashboardSessionId?: string | null;
}): Promise<ChatRuntimeContext> {
  const args: Record<string, string | number | null> = {
    p_request_id: input.requestId,
    p_organization_id: input.orgId,
    p_authenticated_user_id: input.authenticatedUserId,
    p_reservation_ttl_seconds: 300,
  };
  if (input.dashboardSessionId) args.p_dashboard_session_id = input.dashboardSessionId;
  const { data, error } = await callAdminRpc("prepare_dashboard_chat", args);
  if (error) throw new Error(error.message);
  return runtimeFromPayload(parsePreparedWidgetChat(data), input.requestId);
}

export async function completeChatRequest(input: {
  requestId: string;
  response: ChatResponse;
  state: ConversationState | null;
  postprocess: ChatPostprocessPayload;
}): Promise<{ completed: boolean; idempotent?: boolean; queueMessageId?: number }> {
  const payload: ChatPostprocessPayload = {
    ...input.postprocess,
    requestId: input.requestId,
  };
  const { data, error } = await callAdminRpc("complete_chat_request", {
    p_request_id: input.requestId,
    p_state: input.state ?? {},
    p_postprocess: {
      ...payload,
      resultPayload: input.response,
    },
    p_memory: buildConversationMemoryUpdate({
      question: payload.question,
      answer: input.response.answer,
      citations: toPublicChatCitations(input.response.citations),
    }),
  });
  if (error) throw new Error(error.message);
  const result = data as {
    completed?: boolean;
    idempotent?: boolean;
    queueMessageId?: number;
  } | null;
  if (!result?.completed) throw new Error("Chat settlement failed");
  return {
    completed: true,
    idempotent: result.idempotent,
    queueMessageId: result.queueMessageId,
  };
}

export async function releaseChatRequest(
  requestId: string,
  reason: string
): Promise<void> {
  const { error } = await callAdminRpc("release_chat_request", {
    p_request_id: requestId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

/** Best-effort immediate drain; Supabase Cron retries the same durable queue. */
export function scheduleImmediatePostprocess(): void {
  after(async () => {
    try {
      await processQueuedChatPostprocess(1);
    } catch (error) {
      console.error("[chat-postprocess] immediate drain failed", error);
    }
  });
}
