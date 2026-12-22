import { createHash } from "crypto";
import { after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatCitation, ChatLanguage } from "@/types";

/** Phase 1 short TTL — stale KB risk bounded without per-reindex invalidation */
export const ANSWER_CACHE_TTL_MS = 20 * 60 * 1000;

const DEFAULT_LIMIT = 5;
const DEFAULT_THRESHOLD = 0.5;

export type AnswerCacheScope = {
  importJobId?: string | null;
  limit?: number | null;
  threshold?: number | null;
  language: ChatLanguage;
  knowledgeRevision?: number;
  /** Assistant settings fingerprint, so editing any setting stops reusing old answers. */
  settingsFingerprint?: string;
};

function normalizeQuestion(question: string): string {
  return question.toLowerCase().replace(/\s+/g, " ").trim();
}

export function answerQuestionHash(question: string): string {
  return createHash("sha256")
    .update(normalizeQuestion(question))
    .digest("hex")
    .slice(0, 32);
}

/** @deprecated Prefer answerQuestionHash + scope fingerprint */
export function answerCacheKey(orgId: string, question: string): string {
  return `${orgId}:${answerQuestionHash(question)}`;
}

async function getKnowledgeFingerprint(orgId: string): Promise<string> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("import_jobs")
      .select("id, updated_at, status")
      .eq("organization_id", orgId)
      .order("updated_at", { ascending: false })
      .limit(5);
    if (!data || data.length === 0) return "none";
    return data
      .map((row) => `${row.id}:${row.updated_at}:${row.status}`)
      .join("|");
  } catch {
    return "none";
  }
}

/**
 * Full fingerprint: KB content + retrieval scope + language.
 * Prevents importJobId-scoped / language collisions.
 */
export async function buildAnswerCacheFingerprint(
  orgId: string,
  scope: AnswerCacheScope
): Promise<string> {
  const knowledge =
    scope.knowledgeRevision === undefined
      ? await getKnowledgeFingerprint(orgId)
      : `revision:${scope.knowledgeRevision}`;
  const limit = scope.limit ?? DEFAULT_LIMIT;
  const threshold = scope.threshold ?? DEFAULT_THRESHOLD;
  const importJobId = scope.importJobId ?? null;
  const payload = JSON.stringify({
    knowledge,
    importJobId,
    limit,
    threshold,
    language: scope.language,
    settings: scope.settingsFingerprint ?? null,
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 40);
}

export async function getCachedAnswer(
  orgId: string,
  question: string,
  scope: AnswerCacheScope
): Promise<{ answer: string; citations: ChatCitation[] } | null> {
  try {
    const admin = createAdminClient();
    const questionHash = answerQuestionHash(question);
    const fingerprint = await buildAnswerCacheFingerprint(orgId, scope);
    const now = new Date().toISOString();

    const { data } = await admin
      .from("chat_answer_cache")
      .select("answer, citations, expires_at")
      .eq("organization_id", orgId)
      .eq("question_hash", questionHash)
      .eq("fingerprint", fingerprint)
      .gt("expires_at", now)
      .maybeSingle();

    if (!data) return null;

    return {
      answer: data.answer as string,
      citations: (data.citations as ChatCitation[]) ?? [],
    };
  } catch {
    return null;
  }
}

/**
 * Stores pre-compose RAG answer only — never blended follow-up text.
 */
export async function setCachedAnswer(input: {
  orgId: string;
  question: string;
  answer: string;
  citations: ChatCitation[];
  scope: AnswerCacheScope;
}): Promise<void> {
  const admin = createAdminClient();
  const questionHash = answerQuestionHash(input.question);
  const fingerprint = await buildAnswerCacheFingerprint(
    input.orgId,
    input.scope
  );
  const expiresAt = new Date(Date.now() + ANSWER_CACHE_TTL_MS).toISOString();

  const { error } = await admin.from("chat_answer_cache").upsert(
    {
      organization_id: input.orgId,
      question_hash: questionHash,
      fingerprint,
      answer: input.answer,
      citations: input.citations,
      expires_at: expiresAt,
    },
    { onConflict: "organization_id,question_hash,fingerprint" }
  );
  if (error) throw new Error(`Answer cache write failed: ${error.message}`);
}

export function scheduleCachedAnswer(
  input: Parameters<typeof setCachedAnswer>[0]
): void {
  after(async () => {
    try {
      await setCachedAnswer(input);
    } catch (error) {
      // Compatibility callers are best-effort. The durable queue invokes
      // setCachedAnswer directly and retries failures instead.
      console.error("[chat-answer-cache] deferred write failed", error);
    }
  });
}

export async function pruneExpiredAnswerCache(): Promise<number> {
  try {
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { data, error } = await admin
      .from("chat_answer_cache")
      .delete()
      .lt("expires_at", now)
      .select("id");
    if (error) return 0;
    return data?.length ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Explicit invalidation for import flows that want an additional revision
 * boundary. The RPC advances the revision and deletes cached rows in one
 * database transaction. Document-chunk triggers provide the primary durable
 * invalidation when searchable knowledge changes.
 */
export async function invalidateAnswerCacheForOrg(
  orgId: string
): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("bump_knowledge_revision", {
    p_organization_id: orgId,
  });
  if (error) {
    throw new Error(`Knowledge cache invalidation failed: ${error.message}`);
  }
  if (data === null || data === undefined) {
    throw new Error(
      "Knowledge cache invalidation failed: organization not found"
    );
  }
}

/** Test helper — clears Postgres rows for org when possible */
export function clearAnswerCache(): void {
  // No in-memory store; tests should use prune or org invalidate
}
