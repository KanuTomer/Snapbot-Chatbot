import { after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatCitation, RetrievalResult } from "@/types";

export type RetrievalLogInput = {
  requestId?: string;
  orgId: string;
  chunks: RetrievalResult[];
  citations: ChatCitation[];
  messageId?: string | null;
};

export async function persistChunkRetrievalLog(
  input: RetrievalLogInput
): Promise<void> {
  if (input.chunks.length === 0) return;

  const citedIds = new Set(
    input.citations.map((c) => c.chunkId).filter(Boolean)
  );
  const admin = createAdminClient();
  const rows = input.chunks.map((chunk) => ({
    organization_id: input.orgId,
    request_id: input.requestId ?? null,
    chunk_id: chunk.id,
    page_id: chunk.importedPageId,
    message_id: input.messageId ?? null,
    similarity: chunk.similarity,
    was_cited: citedIds.has(chunk.id),
  }));

  const query = input.requestId
    ? admin
        .from("chunk_retrieval_logs")
        .upsert(rows, { onConflict: "request_id,chunk_id", ignoreDuplicates: true })
    : admin.from("chunk_retrieval_logs").insert(rows);
  const { error } = await query;
  if (error) throw error;
}

/** Fire-and-forget compatibility wrapper for non-durable callers. */
export function scheduleChunkRetrievalLog(input: RetrievalLogInput): void {
  if (input.chunks.length === 0) return;

  after(async () => {
    try {
      await persistChunkRetrievalLog(input);
    } catch (error) {
      console.error("[chunk_retrieval_logs] insert failed", error);
    }
  });
}
