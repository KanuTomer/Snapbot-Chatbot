import { createAdminClient } from "@/lib/supabase/admin";
import {
  deriveIntent,
  deriveLeadScore,
  deriveSentiment,
} from "@/lib/chat-history/enrichment";
import type { ChatResponse, RetrievalResult } from "@/types";

export type ChatHistorySource = "widget" | "dashboard" | "api";

export type ChatHistoryContext = {
  sessionId?: string | null;
  visitorId?: string | null;
  source?: ChatHistorySource;
};

export type PersistChatTurnInput = {
  requestId?: string;
  orgId: string;
  question: string;
  response: ChatResponse;
  chunks: RetrievalResult[];
  history?: ChatHistoryContext;
};

function mapChunks(chunks: RetrievalResult[]) {
  return chunks.map((chunk) => ({
    chunkId: chunk.id,
    content: chunk.content,
    similarity: chunk.similarity,
    pageTitle: chunk.pageTitle,
    pageUrl: chunk.pageUrl,
    chunkIndex: chunk.chunkIndex,
  }));
}

function maxSimilarity(chunks: RetrievalResult[]): number | null {
  if (chunks.length === 0) return null;
  return chunks.reduce(
    (max, chunk) => (chunk.similarity > max ? chunk.similarity : max),
    chunks[0].similarity
  );
}

export async function persistChatTurn(
  input: PersistChatTurnInput
): Promise<void> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const source = input.history?.source ?? "widget";
  const sessionId = input.history?.sessionId || null;
  const visitorId = input.history?.visitorId || null;

  if (input.requestId) {
    const { data: existingRequest, error: existingRequestError } = await admin
      .from("chat_messages")
      .select("id")
      .eq("request_id", input.requestId)
      .limit(1)
      .maybeSingle();
    if (existingRequestError) throw existingRequestError;
    if (existingRequest) return;
  }

  const intent = deriveIntent(input.question, input.response);
  const sentiment = deriveSentiment(input.question, input.response.answer);
  const leadScore = deriveLeadScore(input.question, input.response);
  const retrievedChunks = mapChunks(input.chunks);
  const similarity = maxSimilarity(input.chunks);

  let canonicalScore: number | null = null;
  if (visitorId) {
    const { data: scored, error: scoreError } = await admin
      .from("lead_score_results")
      .select("score")
      .eq("organization_id", input.orgId)
      .eq("visitor_id", visitorId)
      .maybeSingle();
    if (scoreError) throw scoreError;
    if (scored?.score != null) canonicalScore = scored.score;
  }
  const snapshotScore = canonicalScore ?? leadScore;

  let conversationId: string | null = null;
  let messageCount = 0;

  if (sessionId) {
    const { data: existing, error: existingError } = await admin
      .from("chat_conversations")
      .select("id, message_count, visitor_id")
      .eq("session_id", sessionId)
      .maybeSingle();
    if (existingError) throw existingError;

    if (existing) {
      conversationId = existing.id;
      messageCount = existing.message_count;
      if (!existing.visitor_id && visitorId) {
        const { error: visitorUpdateError } = await admin
          .from("chat_conversations")
          .update({ visitor_id: visitorId, updated_at: now })
          .eq("id", existing.id);
        if (visitorUpdateError) throw visitorUpdateError;
      }
    }
  }

  if (!conversationId) {
    const { data: created, error: createError } = await admin
      .from("chat_conversations")
      .insert({
        organization_id: input.orgId,
        visitor_id: visitorId,
        session_id: sessionId,
        source,
        started_at: now,
        last_message_at: now,
        message_count: 0,
        lead_score_snapshot: snapshotScore,
        sentiment_snapshot: sentiment,
      })
      .select("id, message_count")
      .single();

    if (createError || !created) {
      // Race on unique session_id — fetch existing
      if (sessionId) {
        const { data: raced, error: racedError } = await admin
          .from("chat_conversations")
          .select("id, message_count, visitor_id")
          .eq("session_id", sessionId)
          .maybeSingle();
        if (racedError) throw racedError;
        if (raced) {
          conversationId = raced.id;
          messageCount = raced.message_count;
          if (!raced.visitor_id && visitorId) {
            const { error: visitorUpdateError } = await admin
              .from("chat_conversations")
              .update({ visitor_id: visitorId, updated_at: now })
              .eq("id", raced.id);
            if (visitorUpdateError) throw visitorUpdateError;
          }
        }
      }
      if (!conversationId) {
        throw createError ?? new Error("Chat conversation creation failed");
      }
    } else {
      conversationId = created.id;
      messageCount = created.message_count;
    }
  }

  const { error: insertError } = await admin.from("chat_messages").insert([
    {
      conversation_id: conversationId,
      organization_id: input.orgId,
      visitor_id: visitorId,
      session_id: sessionId,
      message_type: "question",
      content: input.question,
      retrieved_chunks: [],
      similarity: null,
      intent,
      lead_score_snapshot: snapshotScore,
      sentiment_snapshot: sentiment,
      response_kind: null,
      language: input.response.language,
      created_at: now,
      request_id: input.requestId ?? null,
    },
    {
      conversation_id: conversationId,
      organization_id: input.orgId,
      visitor_id: visitorId,
      session_id: sessionId,
      message_type: "answer",
      content: input.response.answer,
      retrieved_chunks: retrievedChunks,
      similarity,
      intent,
      lead_score_snapshot: snapshotScore,
      sentiment_snapshot: sentiment,
      response_kind: input.response.kind,
      language: input.response.language,
      created_at: now,
      request_id: input.requestId ?? null,
    },
  ]);

  if (insertError) {
    throw insertError;
  }

  const { error: updateError } = await admin
    .from("chat_conversations")
    .update({
      last_message_at: now,
      message_count: messageCount + 2,
      lead_score_snapshot: snapshotScore,
      sentiment_snapshot: sentiment,
      visitor_id: visitorId,
      updated_at: now,
    })
    .eq("id", conversationId);

  if (updateError) {
    throw updateError;
  }
}
