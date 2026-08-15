import { createClient } from "@/lib/supabase/server";

export type RetrievedChunk = {
  chunkId: string;
  content: string;
  similarity: number;
  pageTitle: string | null;
  pageUrl: string;
  chunkIndex: number;
};

export type ConversationMessage = {
  id: string;
  conversationId: string;
  sessionId: string | null;
  messageType: string;
  content: string;
  retrievedChunks: RetrievedChunk[];
  similarity: number | null;
  intent: string | null;
  leadScoreSnapshot: number | null;
  sentimentSnapshot: string | null;
  responseKind: string | null;
  language: string | null;
  createdAt: string;
};

export type VisitorConversationItem = {
  visitorId: string;
  anonymousCookie: string;
  visitCount: number;
  country: string | null;
  city: string | null;
  lastVisitAt: string;
  lastMessageAt: string;
  conversationCount: number;
  sessionCount: number;
  messageCount: number;
  leadScoreSnapshot: number | null;
  sentimentSnapshot: string | null;
  preview: string | null;
};

export type VisitorSessionGroup = {
  sessionId: string | null;
  startedAt: string;
  lastActiveAt: string;
  currentPage: string | null;
  referrer: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  country: string | null;
  city: string | null;
  conversationIds: string[];
  messages: ConversationMessage[];
};

export type VisitorConversationDetail = {
  visitor: {
    visitorId: string;
    anonymousCookie: string;
    visitCount: number;
    firstVisitAt: string;
    lastVisitAt: string;
    isReturning: boolean;
    country: string | null;
    region: string | null;
    city: string | null;
    ipAddress: string | null;
  };
  summary: {
    conversationCount: number;
    sessionCount: number;
    messageCount: number;
    leadScoreSnapshot: number | null;
    sentimentSnapshot: string | null;
    lastMessageAt: string | null;
  };
  sessions: VisitorSessionGroup[];
};

function parseChunks(value: unknown): RetrievedChunk[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      return {
        chunkId: String(row.chunkId ?? ""),
        content: String(row.content ?? ""),
        similarity: Number(row.similarity ?? 0),
        pageTitle: row.pageTitle == null ? null : String(row.pageTitle),
        pageUrl: String(row.pageUrl ?? ""),
        chunkIndex: Number(row.chunkIndex ?? 0),
      };
    })
    .filter((item): item is RetrievedChunk => item !== null && !!item.chunkId);
}

export async function listConversationVisitors(
  organizationId: string,
  options: { q?: string | null; page?: number; pageSize?: number } = {}
): Promise<{
  items: VisitorConversationItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const q = options.q?.trim() || "";
  const supabase = await createClient();

  let visitorIdsFilter: string[] | null = null;
  if (q) {
    const { data: matchedMessages } = await supabase
      .from("chat_messages")
      .select("conversation_id")
      .eq("organization_id", organizationId)
      .ilike("content", `%${q}%`)
      .limit(500);

    const conversationIds = Array.from(
      new Set((matchedMessages ?? []).map((row) => row.conversation_id))
    );
    if (conversationIds.length === 0) {
      return { items: [], total: 0, page, pageSize };
    }

    const { data: conversations } = await supabase
      .from("chat_conversations")
      .select("visitor_id")
      .eq("organization_id", organizationId)
      .in("id", conversationIds)
      .not("visitor_id", "is", null);

    visitorIdsFilter = Array.from(
      new Set((conversations ?? []).map((row) => row.visitor_id).filter(Boolean))
    ) as string[];

    if (visitorIdsFilter.length === 0) {
      return { items: [], total: 0, page, pageSize };
    }
  }

  let visitorsQuery = supabase
    .from("widget_visitors")
    .select(
      "id, anonymous_cookie, visit_count, country, city, last_visit_at, first_visit_at"
    )
    .eq("organization_id", organizationId)
    .order("last_visit_at", { ascending: false });

  if (visitorIdsFilter) {
    visitorsQuery = visitorsQuery.in("id", visitorIdsFilter);
  }

  const { data: allVisitors, error } = await visitorsQuery;
  if (error) {
    console.error("[chat-history] list visitors failed", error);
    return { items: [], total: 0, page, pageSize };
  }

  const visitorRows = (allVisitors ?? []).slice(from, to + 1);
  const visitorIds = visitorRows.map((row) => row.id);

  const [conversationsRes, questionsRes] = await Promise.all([
    visitorIds.length
      ? supabase
          .from("chat_conversations")
          .select(
            "id, visitor_id, session_id, last_message_at, message_count, lead_score_snapshot, sentiment_snapshot"
          )
          .eq("organization_id", organizationId)
          .in("visitor_id", visitorIds)
      : Promise.resolve({ data: [], error: null }),
    visitorIds.length
      ? supabase
          .from("chat_messages")
          .select("conversation_id, content, created_at")
          .eq("organization_id", organizationId)
          .eq("message_type", "question")
      : Promise.resolve({ data: [], error: null }),
  ]);

  const conversations = conversationsRes.data ?? [];
  const questions = questionsRes.data ?? [];
  const previewByConversation = new Map<string, string>();
  for (const row of questions) {
    if (!previewByConversation.has(row.conversation_id)) {
      previewByConversation.set(row.conversation_id, row.content);
    }
  }

  const items = visitorRows.map((visitor) => {
    const matches = conversations.filter((row) => row.visitor_id === visitor.id);
    const preview =
      matches
        .map((row) => previewByConversation.get(row.id))
        .find(Boolean) ?? null;
    const lastMessageAt =
      matches
        .map((row) => row.last_message_at)
        .sort()
        .at(-1) ?? visitor.last_visit_at;
    const leadScoreSnapshot =
      matches.map((row) => row.lead_score_snapshot).find((v) => v != null) ?? null;
    const sentimentSnapshot =
      matches.map((row) => row.sentiment_snapshot).find(Boolean) ?? null;

    return {
      visitorId: visitor.id,
      anonymousCookie: visitor.anonymous_cookie,
      visitCount: visitor.visit_count,
      country: visitor.country,
      city: visitor.city,
      lastVisitAt: visitor.last_visit_at,
      lastMessageAt,
      conversationCount: matches.length,
      sessionCount: new Set(matches.map((row) => row.session_id).filter(Boolean)).size,
      messageCount: matches.reduce((sum, row) => sum + row.message_count, 0),
      leadScoreSnapshot,
      sentimentSnapshot,
      preview,
    };
  });

  return {
    items,
    total: allVisitors?.length ?? 0,
    page,
    pageSize,
  };
}

export async function getConversationVisitorDetail(
  organizationId: string,
  visitorId: string
): Promise<VisitorConversationDetail | null> {
  const supabase = await createClient();
  const { data: visitor, error: visitorError } = await supabase
    .from("widget_visitors")
    .select(
      "id, anonymous_cookie, visit_count, first_visit_at, last_visit_at, is_returning, country, region, city, ip_address"
    )
    .eq("organization_id", organizationId)
    .eq("id", visitorId)
    .maybeSingle();

  if (visitorError || !visitor) return null;

  const [{ data: sessions }, { data: conversations }] = await Promise.all([
    supabase
      .from("widget_sessions")
      .select(
        "id, created_at, last_active_at, current_page, referrer, browser, os, device, country, city"
      )
      .eq("organization_id", organizationId)
      .eq("visitor_id", visitorId)
      .order("created_at", { ascending: false }),
    supabase
      .from("chat_conversations")
      .select(
        "id, visitor_id, session_id, started_at, last_message_at, message_count, lead_score_snapshot, sentiment_snapshot"
      )
      .eq("organization_id", organizationId)
      .eq("visitor_id", visitorId)
      .order("last_message_at", { ascending: false }),
  ]);

  const conversationRows = conversations ?? [];
  const conversationIds = conversationRows.map((row) => row.id);
  const { data: messages } = conversationIds.length
    ? await supabase
        .from("chat_messages")
        .select(
          "id, conversation_id, session_id, message_type, content, retrieved_chunks, similarity, intent, lead_score_snapshot, sentiment_snapshot, response_kind, language, created_at"
        )
        .eq("organization_id", organizationId)
        .in("conversation_id", conversationIds)
        .order("created_at", { ascending: true })
    : { data: [] };

  const mappedMessages: ConversationMessage[] = (messages ?? []).map((row) => ({
    id: row.id,
    conversationId: row.conversation_id,
    sessionId: row.session_id,
    messageType: row.message_type,
    content: row.content,
    retrievedChunks: parseChunks(row.retrieved_chunks),
    similarity: row.similarity,
    intent: row.intent,
    leadScoreSnapshot: row.lead_score_snapshot,
    sentimentSnapshot: row.sentiment_snapshot,
    responseKind: row.response_kind,
    language: row.language,
    createdAt: row.created_at,
  }));

  const sessionMap = new Map<string | null, VisitorSessionGroup>();
  for (const session of sessions ?? []) {
    sessionMap.set(session.id, {
      sessionId: session.id,
      startedAt: session.created_at,
      lastActiveAt: session.last_active_at,
      currentPage: session.current_page,
      referrer: session.referrer,
      browser: session.browser,
      os: session.os,
      device: session.device,
      country: session.country,
      city: session.city,
      conversationIds: [],
      messages: [],
    });
  }

  for (const conversation of conversationRows) {
    const key = conversation.session_id;
    if (!sessionMap.has(key)) {
      sessionMap.set(key, {
        sessionId: key,
        startedAt: conversation.started_at,
        lastActiveAt: conversation.last_message_at,
        currentPage: null,
        referrer: null,
        browser: null,
        os: null,
        device: null,
        country: visitor.country,
        city: visitor.city,
        conversationIds: [],
        messages: [],
      });
    }
    sessionMap.get(key)?.conversationIds.push(conversation.id);
  }

  for (const message of mappedMessages) {
    const key = message.sessionId;
    if (!sessionMap.has(key)) continue;
    sessionMap.get(key)?.messages.push(message);
  }

  const sessionGroups = Array.from(sessionMap.values()).sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt)
  );

  return {
    visitor: {
      visitorId: visitor.id,
      anonymousCookie: visitor.anonymous_cookie,
      visitCount: visitor.visit_count,
      firstVisitAt: visitor.first_visit_at,
      lastVisitAt: visitor.last_visit_at,
      isReturning: visitor.is_returning,
      country: visitor.country,
      region: visitor.region,
      city: visitor.city,
      ipAddress: visitor.ip_address,
    },
    summary: {
      conversationCount: conversationRows.length,
      sessionCount: sessionGroups.length,
      messageCount: mappedMessages.length,
      leadScoreSnapshot:
        conversationRows.map((row) => row.lead_score_snapshot).find((v) => v != null) ??
        null,
      sentimentSnapshot:
        conversationRows.map((row) => row.sentiment_snapshot).find(Boolean) ?? null,
      lastMessageAt:
        conversationRows.map((row) => row.last_message_at).sort().at(-1) ?? null,
    },
    sessions: sessionGroups,
  };
}
