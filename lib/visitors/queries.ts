import { createAdminClient } from "@/lib/supabase/admin";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";
import {
  getConversationVisitorDetail,
  type VisitorConversationDetail,
} from "@/lib/chat-history/queries";

export type VisitorScoringStatus = "scored" | "pending" | "not_trackable";

export type VisitorListItem = {
  visitorId: string;
  anonymousCookie: string;
  firstSeenAt: string;
  lastSeenAt: string;
  sessionCount: number;
  messageCount: number;
  country: string | null;
  city: string | null;
  leadCategory: string | null;
  leadScore: number | null;
  scoringStatus: VisitorScoringStatus;
  hasContact: boolean;
};

export type VisitorListResult = {
  items: VisitorListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type VisitorDetailProfile = {
  name: string | null;
  email: string | null;
  phone: string | null;
  phoneE164: string | null;
  company: string | null;
  country: string | null;
  teamSize: string | null;
  budget: string | null;
  timeline: string | null;
  industry: string | null;
  useCase: string | null;
  currentSolution: string | null;
  decisionMaker: string | null;
  demoPreference: string | null;
  lastIntent: string | null;
  lastSentiment: string | null;
  lastBuyingStage: string | null;
  profileCompleteness: number;
  updatedAt: string;
};

export type VisitorDetailLeadScore = {
  score: number;
  confidence: number;
  leadCategory: string;
  reason: string | null;
  positiveSignals: string[];
  negativeSignals: string[];
  missingQualificationData: string[];
  computedAt: string;
};

export type VisitorQualificationTurn = {
  id: string;
  questionText: string;
  answerText: string;
  intent: string | null;
  sentiment: string | null;
  buyingStage: string | null;
  demoInterest: boolean;
  pricingInterest: boolean;
  keywords: string[];
  createdAt: string;
};

export type VisitorDetail = {
  visitor: VisitorConversationDetail["visitor"];
  summary: VisitorConversationDetail["summary"];
  sessions: VisitorConversationDetail["sessions"];
  profile: VisitorDetailProfile | null;
  leadScore: VisitorDetailLeadScore | null;
  qualificationTurns: VisitorQualificationTurn[];
};

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function countByKey<T extends { visitor_id: string | null }>(
  rows: T[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.visitor_id) continue;
    map.set(row.visitor_id, (map.get(row.visitor_id) ?? 0) + 1);
  }
  return map;
}

export async function listVisitors(
  organizationId: string,
  options: { q?: string | null; page?: number; pageSize?: number } = {}
): Promise<VisitorListResult> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const q = options.q?.trim() || "";
  const admin = createAdminClient();

  let visitorIdsFilter: string[] | null = null;
  if (q) {
    const pattern = `%${q}%`;
    const [{ data: matchedProfiles }, { data: matchedByCookie }] = await Promise.all([
      admin
        .from("visitor_profiles")
        .select("visitor_id")
        .eq("organization_id", organizationId)
        .or(`email.ilike.${pattern},phone.ilike.${pattern},name.ilike.${pattern}`)
        .limit(500),
      admin
        .from("widget_visitors")
        .select("id")
        .eq("organization_id", organizationId)
        .ilike("anonymous_cookie", pattern)
        .limit(500),
    ]);

    const ids = new Set<string>();
    for (const row of matchedProfiles ?? []) ids.add(row.visitor_id);
    for (const row of matchedByCookie ?? []) ids.add(row.id);

    visitorIdsFilter = Array.from(ids);
    if (visitorIdsFilter.length === 0) {
      return { items: [], total: 0, page, pageSize };
    }
  }

  let visitorsQuery = admin
    .from("widget_visitors")
    .select("id, anonymous_cookie, visit_count, first_visit_at, last_visit_at, country, city")
    .eq("organization_id", organizationId)
    .order("last_visit_at", { ascending: false });

  if (visitorIdsFilter) {
    visitorsQuery = visitorsQuery.in("id", visitorIdsFilter);
  }

  const { data: allVisitors, error } = await visitorsQuery;
  if (error) {
    console.error("[visitors] list failed", error);
    return { items: [], total: 0, page, pageSize };
  }

  const total = allVisitors?.length ?? 0;
  const visitorRows = (allVisitors ?? []).slice(from, to + 1);
  const visitorIds = visitorRows.map((row) => row.id);

  const [{ data: sessions }, { data: messages }, { data: profiles }, { data: scores }] =
    await Promise.all([
      visitorIds.length
        ? admin
            .from("widget_sessions")
            .select("visitor_id")
            .eq("organization_id", organizationId)
            .in("visitor_id", visitorIds)
        : Promise.resolve({ data: [] }),
      visitorIds.length
        ? admin
            .from("chat_messages")
            .select("visitor_id")
            .eq("organization_id", organizationId)
            .in("visitor_id", visitorIds)
        : Promise.resolve({ data: [] }),
      visitorIds.length
        ? admin
            .from("visitor_profiles")
            .select("visitor_id, email, phone")
            .eq("organization_id", organizationId)
            .in("visitor_id", visitorIds)
        : Promise.resolve({ data: [] }),
      visitorIds.length
        ? admin
            .from("lead_score_results")
            .select("visitor_id, score, lead_category")
            .eq("organization_id", organizationId)
            .in("visitor_id", visitorIds)
        : Promise.resolve({ data: [] }),
    ]);

  const sessionCountByVisitor = countByKey(
    (sessions ?? []) as Array<{ visitor_id: string | null }>
  );
  const messageCountByVisitor = countByKey(
    (messages ?? []) as Array<{ visitor_id: string | null }>
  );
  const profileByVisitor = new Map((profiles ?? []).map((row) => [row.visitor_id, row]));
  const scoreByVisitor = new Map((scores ?? []).map((row) => [row.visitor_id, row]));
  const qualificationEnabled = isAiQualificationEnabled();

  const items: VisitorListItem[] = visitorRows.map((visitor) => {
    const profile = profileByVisitor.get(visitor.id);
    const score = scoreByVisitor.get(visitor.id);

    let scoringStatus: VisitorScoringStatus = "not_trackable";
    if (score) {
      scoringStatus = "scored";
    } else if (qualificationEnabled) {
      scoringStatus = "pending";
    }

    return {
      visitorId: visitor.id,
      anonymousCookie: visitor.anonymous_cookie,
      firstSeenAt: visitor.first_visit_at,
      lastSeenAt: visitor.last_visit_at,
      sessionCount: sessionCountByVisitor.get(visitor.id) ?? 0,
      messageCount: messageCountByVisitor.get(visitor.id) ?? 0,
      country: visitor.country,
      city: visitor.city,
      leadCategory: score?.lead_category ?? null,
      leadScore: score?.score ?? null,
      scoringStatus,
      hasContact: Boolean(profile?.email || profile?.phone),
    };
  });

  return { items, total, page, pageSize };
}

export async function getVisitorDetail(
  organizationId: string,
  visitorId: string
): Promise<VisitorDetail | null> {
  const admin = createAdminClient();

  const [historyDetail, { data: profile }, { data: leadScore }, { data: turns }] =
    await Promise.all([
      getConversationVisitorDetail(organizationId, visitorId),
      admin
        .from("visitor_profiles")
        .select(
          "name, email, phone, phone_e164, company, country, team_size, budget, timeline, industry, use_case, current_solution, decision_maker, demo_preference, last_intent, last_sentiment, last_buying_stage, profile_completeness, updated_at"
        )
        .eq("organization_id", organizationId)
        .eq("visitor_id", visitorId)
        .maybeSingle(),
      admin
        .from("lead_score_results")
        .select(
          "score, confidence, lead_category, reason, positive_signals, negative_signals, missing_qualification_data, computed_at"
        )
        .eq("organization_id", organizationId)
        .eq("visitor_id", visitorId)
        .maybeSingle(),
      admin
        .from("qualification_turns")
        .select(
          "id, question_text, answer_text, intent, sentiment, buying_stage, demo_interest, pricing_interest, keywords, created_at"
        )
        .eq("organization_id", organizationId)
        .eq("visitor_id", visitorId)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  if (!historyDetail) return null;

  return {
    visitor: historyDetail.visitor,
    summary: historyDetail.summary,
    sessions: historyDetail.sessions,
    profile: profile
      ? {
          name: profile.name,
          email: profile.email,
          phone: profile.phone,
          phoneE164: profile.phone_e164,
          company: profile.company,
          country: profile.country,
          teamSize: profile.team_size,
          budget: profile.budget,
          timeline: profile.timeline,
          industry: profile.industry,
          useCase: profile.use_case,
          currentSolution: profile.current_solution,
          decisionMaker: profile.decision_maker,
          demoPreference: profile.demo_preference,
          lastIntent: profile.last_intent,
          lastSentiment: profile.last_sentiment,
          lastBuyingStage: profile.last_buying_stage,
          profileCompleteness: profile.profile_completeness,
          updatedAt: profile.updated_at,
        }
      : null,
    leadScore: leadScore
      ? {
          score: leadScore.score,
          confidence: Number(leadScore.confidence ?? 0),
          leadCategory: leadScore.lead_category,
          reason: leadScore.reason,
          positiveSignals: toStringArray(leadScore.positive_signals),
          negativeSignals: toStringArray(leadScore.negative_signals),
          missingQualificationData: toStringArray(leadScore.missing_qualification_data),
          computedAt: leadScore.computed_at,
        }
      : null,
    qualificationTurns: (turns ?? []).map((turn) => ({
      id: turn.id,
      questionText: turn.question_text,
      answerText: turn.answer_text,
      intent: turn.intent,
      sentiment: turn.sentiment,
      buyingStage: turn.buying_stage,
      demoInterest: turn.demo_interest,
      pricingInterest: turn.pricing_interest,
      keywords: toStringArray(turn.keywords),
      createdAt: turn.created_at,
    })),
  };
}
