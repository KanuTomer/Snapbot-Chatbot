import type { AiUsageSource } from "@/lib/ai-usage/record";
import { embedText } from "@/lib/gemini/embeddings";
import { aiProviderForKey } from "@/lib/openai/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { toPgVector } from "@/lib/rag/vector";
import type { RetrievalResult } from "@/types";

type SearchOptions = {
  limit?: number;
  threshold?: number;
  importJobId?: string;
  apiKey?: string;
  onTiming?: (part: "embed" | "search", ms: number) => void;
  /** Aborts the query embedding when the client goes away. */
  signal?: AbortSignal;
  /** Who the search is for. Defaults to staff in the dashboard, which doesn't count as spend. */
  usageSource?: AiUsageSource;
};

/**
 * The similarity threshold is set on Gemini's scale. OpenAI's embeddings score
 * related text lower, so the same setting is scaled down for them: the default
 * of 0.50 becomes 0.20. In a test on 22 Dec 2026, questions the content answers
 * scored 0.21–0.70, with Hindi and Hinglish lowest. Unrelated text above the
 * threshold is harmless: the chat model still declines to answer from it.
 */
const OPENAI_SIMILARITY_SCALE = 0.4;

type MatchRow = {
  id: string;
  content: string;
  chunk_index: number;
  page_title: string | null;
  page_url: string;
  imported_page_id: string;
  import_job_id: string;
  similarity: number;
};

function dedupeChunks(rows: RetrievalResult[]): RetrievalResult[] {
  const seenPages = new Set<string>();
  const seenContent = new Set<string>();
  const out: RetrievalResult[] = [];

  for (const row of rows) {
    const contentKey = row.content.slice(0, 160).toLowerCase();
    if (seenPages.has(row.importedPageId) && seenContent.has(contentKey)) {
      continue;
    }
    seenPages.add(row.importedPageId);
    seenContent.add(contentKey);
    out.push(row);
  }

  return out;
}

export async function searchSimilarChunks(
  orgId: string,
  query: string,
  options: SearchOptions = {}
): Promise<RetrievalResult[]> {
  const { limit = 5, threshold = 0.0, importJobId, apiKey, onTiming, signal } = options;

  const embedStart = performance.now();
  const queryEmbedding = await embedText(query, "query", apiKey, {
    signal,
    usageTag: { orgId, kind: "query_embedding", source: options.usageSource ?? "tester" },
  });
  onTiming?.("embed", Math.round(performance.now() - embedStart));

  const searchStart = performance.now();
  // Every caller authorizes the organization before retrieval. Use the
  // service-role client here so public widgets do not depend on a browser
  // session and the vector RPC can remain unavailable to anon clients.
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc("match_document_chunks", {
    query_embedding: toPgVector(queryEmbedding),
    match_organization_id: orgId,
    match_count: limit,
    match_threshold:
      aiProviderForKey(apiKey) === "openai" ? threshold * OPENAI_SIMILARITY_SCALE : threshold,
    filter_import_job_id: importJobId ?? undefined,
  });
  onTiming?.("search", Math.round(performance.now() - searchStart));

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as MatchRow[];

  const mapped = rows.map((row) => ({
    id: row.id,
    content: row.content,
    chunkIndex: row.chunk_index,
    pageTitle: row.page_title,
    pageUrl: row.page_url,
    importedPageId: row.imported_page_id,
    importJobId: row.import_job_id,
    similarity: row.similarity,
  }));

  const deduped = dedupeChunks(mapped);

  // Early accept: if top hit is very strong, keep top results only (no expand)
  if (deduped[0]?.similarity >= 0.85) {
    return deduped.slice(0, Math.min(limit, 3));
  }

  return deduped.slice(0, limit);
}
