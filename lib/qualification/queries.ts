import { createAdminClient } from "@/lib/supabase/admin";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";

type Filters = {
  from?: string | null;
  to?: string | null;
  country?: string | null;
  intent?: string | null;
  sentiment?: string | null;
  leadCategory?: string | null;
  buyingStage?: string | null;
  minScore?: number | null;
};

export type QualificationLeadRow = {
  visitorId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  score: number;
  confidence: number;
  leadCategory: string;
  intent: string | null;
  sentiment: string | null;
  buyingStage: string | null;
  lastQuestion: string;
  updatedAt: string;
  actionable: boolean;
};

export type ChatHeatmapCell = {
  weekday: number;
  hour: number;
  count: number;
};

export type QualificationAnalytics = {
  totals: {
    analyzedTurns: number;
    visitors: number;
    demoRequests: number;
    pricingInterest: number;
    enterpriseLeads: number;
    returningVisitors: number;
    actionableLeads: number;
  };
  topQuestions: Array<{ label: string; count: number }>;
  topKeywords: Array<{ label: string; count: number }>;
  intents: Array<{ label: string; count: number }>;
  sentiments: Array<{ label: string; count: number }>;
  buyingStages: Array<{ label: string; count: number }>;
  leadCategories: Array<{ label: string; count: number }>;
  leadScoreDistribution: Array<{ label: string; count: number }>;
  countries: Array<{ label: string; count: number }>;
  leads: QualificationLeadRow[];
  leadsDetailed: QualificationLeadRow[];
  chatHeatmap: ChatHeatmapCell[];
  from: string;
  to: string;
};

function normalizeFrom(value?: string | null): string {
  if (!value) {
    return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`).toISOString();
  }
  return value;
}

function normalizeTo(value?: string | null): string {
  if (!value) return new Date().toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`).toISOString();
  }
  return value;
}

function withinRange(value: string, from: string, to: string): boolean {
  return value >= from && value <= to;
}

function bucketScore(score: number): string {
  if (score <= 25) return "0-25";
  if (score <= 50) return "26-50";
  if (score <= 75) return "51-75";
  return "76-100";
}

function countMapPush(map: Map<string, number>, value: string | null | undefined) {
  if (!value) return;
  map.set(value, (map.get(value) ?? 0) + 1);
}

function toRows(map: Map<string, number>, limit = 8) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

function isActionable(lead: {
  email: string | null;
  phone: string | null;
  score: number;
  leadCategory: string;
}): boolean {
  const hasContact = Boolean(lead.email || lead.phone);
  const warmOrBetter =
    lead.score >= 26 ||
    ["Warm", "Hot", "Very Hot"].includes(lead.leadCategory);
  return hasContact && warmOrBetter;
}

function emptyAnalytics(from: string, to: string): QualificationAnalytics {
  return {
    totals: {
      analyzedTurns: 0,
      visitors: 0,
      demoRequests: 0,
      pricingInterest: 0,
      enterpriseLeads: 0,
      returningVisitors: 0,
      actionableLeads: 0,
    },
    topQuestions: [],
    topKeywords: [],
    intents: [],
    sentiments: [],
    buyingStages: [],
    leadCategories: [],
    leadScoreDistribution: [],
    countries: [],
    leads: [],
    leadsDetailed: [],
    chatHeatmap: [],
    from,
    to,
  };
}

export async function getQualificationAnalytics(
  orgId: string,
  filters: Filters = {}
): Promise<QualificationAnalytics> {
  const from = normalizeFrom(filters.from);
  const to = normalizeTo(filters.to);

  if (!isAiQualificationEnabled()) {
    return emptyAnalytics(from, to);
  }

  const admin = createAdminClient();
  const [
    { data: turns },
    { data: results },
    { data: profiles },
    { data: visitors },
    { data: messages },
  ] = await Promise.all([
    admin
      .from("qualification_turns")
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(500),
    admin
      .from("lead_score_results")
      .select("*")
      .eq("organization_id", orgId),
    admin
      .from("visitor_profiles")
      .select("*")
      .eq("organization_id", orgId),
    admin
      .from("widget_visitors")
      .select("id, country, is_returning")
      .eq("organization_id", orgId),
    admin
      .from("chat_messages")
      .select("created_at")
      .eq("organization_id", orgId)
      .gte("created_at", from)
      .lte("created_at", to)
      .limit(5000),
  ]);

  const resultByVisitor = new Map((results ?? []).map((row) => [row.visitor_id, row]));
  const profileByVisitor = new Map((profiles ?? []).map((row) => [row.visitor_id, row]));
  const visitorById = new Map((visitors ?? []).map((row) => [row.id, row]));

  const questionMap = new Map<string, number>();
  const keywordMap = new Map<string, number>();
  const intentMap = new Map<string, number>();
  const sentimentMap = new Map<string, number>();
  const stageMap = new Map<string, number>();
  const categoryMap = new Map<string, number>();
  const scoreMap = new Map<string, number>();
  const countryMap = new Map<string, number>();
  const returningSet = new Set<string>();

  const leadRows = new Map<string, QualificationLeadRow>();
  let demoRequests = 0;
  let pricingInterest = 0;
  let enterpriseLeads = 0;
  let analyzedTurns = 0;

  for (const turn of turns ?? []) {
    if (!withinRange(turn.created_at, from, to)) continue;

    const profile = turn.visitor_id ? profileByVisitor.get(turn.visitor_id) : null;
    const visitor = turn.visitor_id ? visitorById.get(turn.visitor_id) : null;
    const lead = turn.visitor_id ? resultByVisitor.get(turn.visitor_id) : null;

    if (filters.country && (profile?.country ?? visitor?.country ?? null) !== filters.country) {
      continue;
    }
    if (filters.intent && turn.intent !== filters.intent) continue;
    if (filters.sentiment && turn.sentiment !== filters.sentiment) continue;
    if (filters.buyingStage && turn.buying_stage !== filters.buyingStage) continue;
    if (filters.leadCategory && lead?.lead_category !== filters.leadCategory) continue;
    if (filters.minScore && (lead?.score ?? 0) < filters.minScore) continue;

    analyzedTurns += 1;
    if (turn.demo_interest) demoRequests += 1;
    if (turn.pricing_interest) pricingInterest += 1;
    if (((turn.enterprise_signals as string[] | null) ?? []).length > 0) {
      enterpriseLeads += 1;
    }
    if (visitor?.is_returning && turn.visitor_id) {
      returningSet.add(turn.visitor_id);
    }

    countMapPush(questionMap, turn.question_text);
    countMapPush(intentMap, turn.intent);
    countMapPush(sentimentMap, turn.sentiment);
    countMapPush(stageMap, turn.buying_stage);
    countMapPush(countryMap, profile?.country ?? visitor?.country ?? null);

    for (const keyword of (turn.keywords as string[] | null) ?? []) {
      countMapPush(keywordMap, keyword);
    }

    if (lead?.lead_category) {
      countMapPush(categoryMap, lead.lead_category);
      countMapPush(scoreMap, bucketScore(lead.score));
    }

    if (turn.visitor_id && lead) {
      const row: QualificationLeadRow = {
        visitorId: turn.visitor_id,
        name: profile?.name ?? null,
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        country: profile?.country ?? visitor?.country ?? null,
        score: lead.score,
        confidence: Number(lead.confidence ?? 0),
        leadCategory: lead.lead_category,
        intent: turn.intent,
        sentiment: turn.sentiment,
        buyingStage: turn.buying_stage,
        lastQuestion: turn.question_text,
        updatedAt: turn.created_at,
        actionable: false,
      };
      row.actionable = isActionable(row);
      leadRows.set(turn.visitor_id, row);
    }
  }

  // Also include scored visitors that have profiles but no turn in the filtered window
  for (const [visitorId, lead] of resultByVisitor) {
    if (leadRows.has(visitorId)) continue;
    const profile = profileByVisitor.get(visitorId);
    const visitor = visitorById.get(visitorId);
    if (filters.country && (profile?.country ?? visitor?.country ?? null) !== filters.country) {
      continue;
    }
    if (filters.leadCategory && lead.lead_category !== filters.leadCategory) continue;
    if (filters.minScore && lead.score < filters.minScore) continue;
    if (!withinRange(lead.computed_at, from, to)) continue;

    const row: QualificationLeadRow = {
      visitorId,
      name: profile?.name ?? null,
      email: profile?.email ?? null,
      phone: profile?.phone ?? null,
      country: profile?.country ?? visitor?.country ?? null,
      score: lead.score,
      confidence: Number(lead.confidence ?? 0),
      leadCategory: lead.lead_category,
      intent: profile?.last_intent ?? null,
      sentiment: profile?.last_sentiment ?? null,
      buyingStage: profile?.last_buying_stage ?? null,
      lastQuestion: "—",
      updatedAt: lead.computed_at,
      actionable: false,
    };
    row.actionable = isActionable(row);
    leadRows.set(visitorId, row);
  }

  const leadsDetailed = [...leadRows.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 100);

  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const heatmapMap = new Map<string, number>();
  for (const message of messages ?? []) {
    const time = new Date(message.created_at).getTime();
    if (Number.isNaN(time)) continue;
    // Bucket in IST (UTC+05:30, no daylight saving).
    const date = new Date(time + IST_OFFSET_MS);
    const weekday = date.getUTCDay();
    const hour = date.getUTCHours();
    const key = `${weekday}-${hour}`;
    heatmapMap.set(key, (heatmapMap.get(key) ?? 0) + 1);
  }

  const chatHeatmap: ChatHeatmapCell[] = [...heatmapMap.entries()].map(
    ([key, count]) => {
      const [weekday, hour] = key.split("-").map(Number);
      return { weekday, hour, count };
    }
  );

  return {
    totals: {
      analyzedTurns,
      visitors: leadRows.size,
      demoRequests,
      pricingInterest,
      enterpriseLeads,
      returningVisitors: returningSet.size,
      actionableLeads: leadsDetailed.filter((lead) => lead.actionable).length,
    },
    topQuestions: toRows(questionMap),
    topKeywords: toRows(keywordMap),
    intents: toRows(intentMap),
    sentiments: toRows(sentimentMap),
    buyingStages: toRows(stageMap),
    leadCategories: toRows(categoryMap),
    leadScoreDistribution: toRows(scoreMap),
    countries: toRows(countryMap),
    leads: leadsDetailed.slice(0, 50),
    leadsDetailed,
    chatHeatmap,
    from,
    to,
  };
}

export async function getQualificationVisitorDetail(
  orgId: string,
  visitorId: string
) {
  const admin = createAdminClient();
  const [{ data: profile }, { data: turns }, { data: lead }] = await Promise.all([
    admin
      .from("visitor_profiles")
      .select("*")
      .eq("organization_id", orgId)
      .eq("visitor_id", visitorId)
      .maybeSingle(),
    admin
      .from("qualification_turns")
      .select("*")
      .eq("organization_id", orgId)
      .eq("visitor_id", visitorId)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("lead_score_results")
      .select("*")
      .eq("organization_id", orgId)
      .eq("visitor_id", visitorId)
      .maybeSingle(),
  ]);

  return { profile, turns: turns ?? [], lead: lead ?? null };
}
