import { createAdminClient } from "@/lib/supabase/admin";

export type PageUsageRow = {
  pageId: string;
  title: string;
  url: string;
  retrievals: number;
};

export type ChunkUsageRow = {
  chunkId: string;
  pageTitle: string;
  pageUrl: string;
  chunkIndex: number;
  contentPreview: string;
  retrievals: number;
};

export type MissingQuestionCluster = { question: string; count: number };

export type KbInsights = {
  totals: {
    totalPages: number;
    totalChunks: number;
    totalRetrievals: number;
    totalAnswers: number;
    noAnswerCount: number;
    coveragePercentage: number;
  };
  mostUsedPages: PageUsageRow[];
  unusedPages: Array<{ pageId: string; title: string; url: string }>;
  unusedDaysWindow: number;
  mostRetrievedChunks: ChunkUsageRow[];
  failedAnswers: { count: number; recentQuestions: string[] };
  topMissingQuestions: MissingQuestionCluster[];
  missingDocumentationSuggestions: string[];
};

function emptyInsights(unusedDays: number): KbInsights {
  return {
    totals: {
      totalPages: 0,
      totalChunks: 0,
      totalRetrievals: 0,
      totalAnswers: 0,
      noAnswerCount: 0,
      coveragePercentage: 0,
    },
    mostUsedPages: [],
    unusedPages: [],
    unusedDaysWindow: unusedDays,
    mostRetrievedChunks: [],
    failedAnswers: { count: 0, recentQuestions: [] },
    topMissingQuestions: [],
    missingDocumentationSuggestions: [],
  };
}

function normalizeQuestion(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[?.!]+$/g, "");
}

function truncate(value: string, length = 160): string {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

export async function getKbInsights(
  organizationId: string,
  options: { unusedDays?: number } = {}
): Promise<KbInsights> {
  const unusedDays = options.unusedDays ?? 30;
  const unusedCutoff = new Date(
    Date.now() - unusedDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const admin = createAdminClient();

  const [
    { data: pageChunks },
    { data: retrievalLogs },
    { data: recentRetrievalLogs },
    { data: chunks },
    { count: totalAnswersCount },
    { data: noAnswerMessages },
  ] = await Promise.all([
    admin
      .from("document_chunks")
      .select("imported_page_id, page_title, page_url")
      .eq("organization_id", organizationId)
      .limit(10000),
    admin
      .from("chunk_retrieval_logs")
      .select("chunk_id, page_id")
      .eq("organization_id", organizationId)
      .limit(20000),
    admin
      .from("chunk_retrieval_logs")
      .select("page_id")
      .eq("organization_id", organizationId)
      .gte("created_at", unusedCutoff)
      .limit(20000),
    admin
      .from("document_chunks")
      .select("id, page_title, page_url, chunk_index, content")
      .eq("organization_id", organizationId)
      .limit(10000),
    admin
      .from("chat_messages")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("message_type", "answer"),
    admin
      .from("chat_messages")
      .select("conversation_id, created_at")
      .eq("organization_id", organizationId)
      .eq("response_kind", "no_answer")
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  if (!pageChunks) return emptyInsights(unusedDays);

  const pageMetaById = new Map<string, { title: string; url: string }>();
  for (const row of pageChunks) {
    if (!pageMetaById.has(row.imported_page_id)) {
      pageMetaById.set(row.imported_page_id, {
        title: row.page_title || "Untitled page",
        url: row.page_url,
      });
    }
  }

  const retrievalCountByPage = new Map<string, number>();
  const retrievalCountByChunk = new Map<string, number>();
  for (const row of retrievalLogs ?? []) {
    retrievalCountByPage.set(row.page_id, (retrievalCountByPage.get(row.page_id) ?? 0) + 1);
    retrievalCountByChunk.set(row.chunk_id, (retrievalCountByChunk.get(row.chunk_id) ?? 0) + 1);
  }

  const recentlyUsedPageIds = new Set(
    (recentRetrievalLogs ?? []).map((row) => row.page_id)
  );

  const mostUsedPages: PageUsageRow[] = [...pageMetaById.entries()]
    .map(([pageId, meta]) => ({
      pageId,
      title: meta.title,
      url: meta.url,
      retrievals: retrievalCountByPage.get(pageId) ?? 0,
    }))
    .sort((a, b) => b.retrievals - a.retrievals)
    .slice(0, 15);

  const unusedPages = [...pageMetaById.entries()]
    .filter(([pageId]) => !recentlyUsedPageIds.has(pageId))
    .map(([pageId, meta]) => ({ pageId, title: meta.title, url: meta.url }))
    .slice(0, 30);

  const chunkMetaById = new Map(
    (chunks ?? []).map((row) => [row.id, row])
  );

  const mostRetrievedChunks: ChunkUsageRow[] = [...retrievalCountByChunk.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([chunkId, retrievals]) => {
      const meta = chunkMetaById.get(chunkId);
      return {
        chunkId,
        pageTitle: meta?.page_title || "Untitled page",
        pageUrl: meta?.page_url ?? "",
        chunkIndex: meta?.chunk_index ?? 0,
        contentPreview: meta ? truncate(meta.content) : "",
        retrievals,
      };
    });

  const noAnswerRows = noAnswerMessages ?? [];
  const conversationIds = [...new Set(noAnswerRows.map((row) => row.conversation_id))];

  const { data: questionRows } = conversationIds.length
    ? await admin
        .from("chat_messages")
        .select("conversation_id, content, created_at")
        .eq("organization_id", organizationId)
        .eq("message_type", "question")
        .in("conversation_id", conversationIds)
    : { data: [] };

  const questionByPairKey = new Map<string, string>();
  for (const row of questionRows ?? []) {
    questionByPairKey.set(`${row.conversation_id}|${row.created_at}`, row.content);
  }

  const missingQuestions = noAnswerRows
    .map((row) => questionByPairKey.get(`${row.conversation_id}|${row.created_at}`))
    .filter((question): question is string => Boolean(question));

  const missingQuestionMap = new Map<string, number>();
  for (const question of missingQuestions) {
    const normalized = normalizeQuestion(question);
    if (!normalized) continue;
    missingQuestionMap.set(normalized, (missingQuestionMap.get(normalized) ?? 0) + 1);
  }

  const topMissingQuestions: MissingQuestionCluster[] = [...missingQuestionMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([question, count]) => ({ question, count }));

  const missingDocumentationSuggestions = topMissingQuestions
    .slice(0, 6)
    .map(
      (cluster) =>
        `Add documentation covering "${cluster.question}" — asked ${cluster.count} time${cluster.count === 1 ? "" : "s"} with no answer found.`
    );

  const totalAnswers = totalAnswersCount ?? 0;
  const noAnswerCount = noAnswerRows.length;
  const coveragePercentage =
    totalAnswers > 0
      ? Math.round(((totalAnswers - noAnswerCount) / totalAnswers) * 1000) / 10
      : 0;

  return {
    totals: {
      totalPages: pageMetaById.size,
      totalChunks: chunks?.length ?? 0,
      totalRetrievals: retrievalLogs?.length ?? 0,
      totalAnswers,
      noAnswerCount,
      coveragePercentage,
    },
    mostUsedPages,
    unusedPages,
    unusedDaysWindow: unusedDays,
    mostRetrievedChunks,
    failedAnswers: {
      count: noAnswerCount,
      recentQuestions: missingQuestions.slice(0, 10),
    },
    topMissingQuestions,
    missingDocumentationSuggestions,
  };
}
