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

export async function processChatPostprocessStage(
  stage: ChatPostprocessStage,
  payload: ChatPostprocessPayload
): Promise<void> {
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
        billingUserId: payload.billingUserId,
        history: payload.history,
      });
      return;
  }
}
