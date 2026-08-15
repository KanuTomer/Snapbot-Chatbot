import { createAdminClient } from "@/lib/supabase/admin";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";

export type CountRow = { label: string; count: number };

export type CampaignRow = {
  utmSource: string;
  utmCampaign: string;
  sessions: number;
  visitors: number;
  contacts: number;
  scoredLeads: number;
  avgScore: number | null;
};

export type ReturningVisitorRow = {
  visitorId: string;
  anonymousCookie: string;
  visitCount: number;
  lastVisitAt: string;
  country: string | null;
  leadCategory: string | null;
};

export type LocationRow = { label: string; count: number; percentage: number };

export type ConversationInsights = {
  totals: {
    totalQuestions: number;
    uniqueQuestions: number;
    returningVisitors: number;
    campaignsTracked: number;
  };
  topQuestions: CountRow[];
  topKeywords: CountRow[];
  intents: CountRow[];
  sentiments: CountRow[];
  buyingStages: CountRow[];
  campaigns: CampaignRow[];
  returningVisitors: ReturningVisitorRow[];
  topCountries: LocationRow[];
  topCities: LocationRow[];
};

function emptyInsights(): ConversationInsights {
  return {
    totals: {
      totalQuestions: 0,
      uniqueQuestions: 0,
      returningVisitors: 0,
      campaignsTracked: 0,
    },
    topQuestions: [],
    topKeywords: [],
    intents: [],
    sentiments: [],
    buyingStages: [],
    campaigns: [],
    returningVisitors: [],
    topCountries: [],
    topCities: [],
  };
}

function normalizeQuestion(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[?.!]+$/g, "");
}

function pushCount(map: Map<string, number>, value: string | null | undefined) {
  if (!value) return;
  map.set(value, (map.get(value) ?? 0) + 1);
}

function toCountRows(map: Map<string, number>, limit = 10): CountRow[] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

function toLocationRows(
  map: Map<string, number>,
  total: number,
  limit = 8
): LocationRow[] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({
      label,
      count,
      percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }));
}

export async function getConversationInsights(
  organizationId: string
): Promise<ConversationInsights> {
  const admin = createAdminClient();

  const [
    { data: questionMessages },
    { data: turns },
    { data: sessions },
    { data: profiles },
    { data: scores },
    { data: visitors },
  ] = await Promise.all([
    admin
      .from("chat_messages")
      .select("content")
      .eq("organization_id", organizationId)
      .eq("message_type", "question")
      .order("created_at", { ascending: false })
      .limit(5000),
    isAiQualificationEnabled()
      ? admin
          .from("qualification_turns")
          .select("keywords, intent, sentiment, buying_stage")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: false })
          .limit(2000)
      : Promise.resolve({ data: [] }),
    admin
      .from("widget_sessions")
      .select("visitor_id, utm_source, utm_campaign")
      .eq("organization_id", organizationId)
      .not("utm_source", "is", null)
      .limit(5000),
    admin
      .from("visitor_profiles")
      .select("visitor_id, email, phone")
      .eq("organization_id", organizationId),
    admin
      .from("lead_score_results")
      .select("visitor_id, score")
      .eq("organization_id", organizationId),
    admin
      .from("widget_visitors")
      .select("id, anonymous_cookie, visit_count, last_visit_at, country, city, is_returning")
      .eq("organization_id", organizationId),
  ]);

  if (!visitors) return emptyInsights();

  const questionMap = new Map<string, number>();
  for (const row of questionMessages ?? []) {
    const normalized = normalizeQuestion(row.content);
    if (!normalized) continue;
    pushCount(questionMap, normalized);
  }

  const keywordMap = new Map<string, number>();
  const intentMap = new Map<string, number>();
  const sentimentMap = new Map<string, number>();
  const stageMap = new Map<string, number>();
  for (const turn of (turns ?? []) as Array<{
    keywords: unknown;
    intent: string | null;
    sentiment: string | null;
    buying_stage: string | null;
  }>) {
    pushCount(intentMap, turn.intent);
    pushCount(sentimentMap, turn.sentiment);
    pushCount(stageMap, turn.buying_stage);
    if (Array.isArray(turn.keywords)) {
      for (const keyword of turn.keywords) {
        if (typeof keyword === "string") pushCount(keywordMap, keyword);
      }
    }
  }

  const profileByVisitor = new Map(
    (profiles ?? []).map((row) => [row.visitor_id, row])
  );
  const scoreByVisitor = new Map((scores ?? []).map((row) => [row.visitor_id, row.score]));

  const campaignMap = new Map<
    string,
    { utmSource: string; utmCampaign: string; sessions: number; visitorIds: Set<string> }
  >();
  for (const session of sessions ?? []) {
    const utmSource = session.utm_source ?? "unknown";
    const utmCampaign = session.utm_campaign ?? "(none)";
    const key = `${utmSource}::${utmCampaign}`;
    const existing = campaignMap.get(key);
    if (existing) {
      existing.sessions += 1;
      if (session.visitor_id) existing.visitorIds.add(session.visitor_id);
    } else {
      const visitorIds = new Set<string>();
      if (session.visitor_id) visitorIds.add(session.visitor_id);
      campaignMap.set(key, { utmSource, utmCampaign, sessions: 1, visitorIds });
    }
  }

  const campaigns: CampaignRow[] = [...campaignMap.values()]
    .map((group) => {
      const visitorIds = [...group.visitorIds];
      const contacts = visitorIds.filter((id) => {
        const profile = profileByVisitor.get(id);
        return Boolean(profile?.email || profile?.phone);
      }).length;
      const scoresForGroup = visitorIds
        .map((id) => scoreByVisitor.get(id))
        .filter((score): score is number => score != null);
      const avgScore =
        scoresForGroup.length > 0
          ? Math.round(
              scoresForGroup.reduce((sum, score) => sum + score, 0) / scoresForGroup.length
            )
          : null;

      return {
        utmSource: group.utmSource,
        utmCampaign: group.utmCampaign,
        sessions: group.sessions,
        visitors: visitorIds.length,
        contacts,
        scoredLeads: scoresForGroup.length,
        avgScore,
      };
    })
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 20);

  const returningVisitors: ReturningVisitorRow[] = visitors
    .filter((visitor) => visitor.is_returning)
    .sort((a, b) => b.last_visit_at.localeCompare(a.last_visit_at))
    .slice(0, 20)
    .map((visitor) => ({
      visitorId: visitor.id,
      anonymousCookie: visitor.anonymous_cookie,
      visitCount: visitor.visit_count,
      lastVisitAt: visitor.last_visit_at,
      country: visitor.country,
      leadCategory: null,
    }));

  const countryMap = new Map<string, number>();
  const cityMap = new Map<string, number>();
  for (const visitor of visitors) {
    pushCount(countryMap, visitor.country);
    if (visitor.city) {
      pushCount(cityMap, `${visitor.city}${visitor.country ? `, ${visitor.country}` : ""}`);
    }
  }

  return {
    totals: {
      totalQuestions: questionMessages?.length ?? 0,
      uniqueQuestions: questionMap.size,
      returningVisitors: returningVisitors.length,
      campaignsTracked: campaigns.length,
    },
    topQuestions: toCountRows(questionMap, 12),
    topKeywords: toCountRows(keywordMap, 12),
    intents: toCountRows(intentMap, 8),
    sentiments: toCountRows(sentimentMap, 8),
    buyingStages: toCountRows(stageMap, 8),
    campaigns,
    returningVisitors,
    topCountries: toLocationRows(countryMap, visitors.length),
    topCities: toLocationRows(cityMap, visitors.length),
  };
}
