"use server";

import { searchSimilarChunks } from "@/lib/rag/search";
import { createClient } from "@/lib/supabase/server";
import type { RagStats, RetrievalResult } from "@/types";

export async function retrieveChunks(
  orgId: string,
  query: string,
  options?: {
    limit?: number;
    threshold?: number;
    importJobId?: string;
  }
): Promise<RetrievalResult[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  return searchSimilarChunks(orgId, query, options);
}

export async function getRagStats(orgId: string): Promise<RagStats> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { totalChunks: 0, indexedPages: 0, lastIndexedAt: null };
  }

  const { count: chunkCount } = await supabase
    .from("document_chunks")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", orgId);

  const { data: pageIds } = await supabase
    .from("document_chunks")
    .select("imported_page_id")
    .eq("organization_id", orgId);

  const uniquePages = new Set(pageIds?.map((row) => row.imported_page_id) ?? []);

  const { data: latest } = await supabase
    .from("document_chunks")
    .select("created_at")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return {
    totalChunks: chunkCount ?? 0,
    indexedPages: uniquePages.size,
    lastIndexedAt: latest?.created_at ?? null,
  };
}
