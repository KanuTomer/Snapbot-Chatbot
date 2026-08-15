import { createAdminClient } from "@/lib/supabase/admin";
import { isAiQualificationEnabled } from "@/lib/qualification/feature-flag";
import type { LeadStatus } from "@/types";

export type LeadsInboxFilters = {
  from?: string | null;
  to?: string | null;
  country?: string | null;
  leadCategory?: string | null;
  minScore?: number | null;
  /** When true, include dashboard/api test contacts */
  includeTestSources?: boolean;
};

export type LeadScoringBadge = "scored" | "scoring_pending" | "not_trackable";

export type LeadsInboxRow = {
  visitorId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  phoneE164: string | null;
  country: string | null;
  score: number | null;
  confidence: number | null;
  leadCategory: string | null;
  intent: string | null;
  sentiment: string | null;
  buyingStage: string | null;
  lastQuestion: string;
  updatedAt: string;
  actionable: boolean;
  scoringBadge: LeadScoringBadge;
  source: "widget" | "dashboard" | "api" | "unknown";
  leadStatus: LeadStatus;
  leadStatusUpdatedAt: string | null;
  leadNotes: string | null;
};

export type LeadsInboxResult = {
  leads: LeadsInboxRow[];
  totals: {
    contactsCaptured: number;
    scoredLeads: number;
    uniqueVisitors: number;
    scoringPending: number;
    notTrackable: number;
  };
};

function isActionable(lead: {
  email: string | null;
  phone: string | null;
  score: number | null;
  leadCategory: string | null;
}): boolean {
  const hasContact = Boolean(lead.email || lead.phone);
  const score = lead.score ?? 0;
  const warmOrBetter =
    score >= 26 ||
    ["Warm", "Hot", "Very Hot"].includes(lead.leadCategory ?? "");
  return hasContact && warmOrBetter;
}

/**
 * Dedicated leads inbox — profiles LEFT JOIN scores.
 * Default: chat_conversations.source = widget only (not visitor_id presence).
 */
export async function getLeadsInbox(
  orgId: string,
  filters: LeadsInboxFilters = {}
): Promise<LeadsInboxResult> {
  const empty: LeadsInboxResult = {
    leads: [],
    totals: {
      contactsCaptured: 0,
      scoredLeads: 0,
      uniqueVisitors: 0,
      scoringPending: 0,
      notTrackable: 0,
    },
  };

  if (!isAiQualificationEnabled()) {
    return empty;
  }

  const admin = createAdminClient();
  const includeTests = Boolean(filters.includeTestSources);

  const [
    { data: profiles },
    { data: results },
    { data: conversations },
    { data: visitors },
    { data: turns },
  ] = await Promise.all([
    admin
      .from("visitor_profiles")
      .select(
        "visitor_id, name, email, phone, phone_e164, country, last_intent, last_sentiment, last_buying_stage, updated_at, created_at, lead_status, lead_status_updated_at, lead_notes"
      )
      .eq("organization_id", orgId),
    admin
      .from("lead_score_results")
      .select("visitor_id, score, confidence, lead_category, computed_at")
      .eq("organization_id", orgId),
    admin
      .from("chat_conversations")
      .select("visitor_id, source, updated_at")
      .eq("organization_id", orgId)
      .limit(5000),
    admin
      .from("widget_visitors")
      .select("id, country, is_returning")
      .eq("organization_id", orgId),
    admin
      .from("qualification_turns")
      .select("visitor_id, question_text, intent, sentiment, buying_stage, created_at")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  const scoreByVisitor = new Map(
    (results ?? []).map((row) => [row.visitor_id as string, row])
  );
  const visitorById = new Map(
    (visitors ?? []).map((row) => [row.id as string, row])
  );

  /** visitorId -> set of sources */
  const sourcesByVisitor = new Map<string, Set<string>>();
  for (const conv of conversations ?? []) {
    const vid = conv.visitor_id as string | null;
    if (!vid) continue;
    const set = sourcesByVisitor.get(vid) ?? new Set<string>();
    set.add((conv.source as string) || "unknown");
    sourcesByVisitor.set(vid, set);
  }

  const latestTurnByVisitor = new Map<
    string,
    {
      question_text: string;
      intent: string | null;
      sentiment: string | null;
      buying_stage: string | null;
    }
  >();
  for (const turn of turns ?? []) {
    const vid = turn.visitor_id as string | null;
    if (!vid || latestTurnByVisitor.has(vid)) continue;
    latestTurnByVisitor.set(vid, {
      question_text: turn.question_text as string,
      intent: (turn.intent as string | null) ?? null,
      sentiment: (turn.sentiment as string | null) ?? null,
      buying_stage: (turn.buying_stage as string | null) ?? null,
    });
  }

  const leads: LeadsInboxRow[] = [];

  for (const profile of profiles ?? []) {
    const visitorId = profile.visitor_id as string;
    const email = (profile.email as string | null) ?? null;
    const phone = (profile.phone as string | null) ?? null;
    if (!email && !phone) continue;

    const sources = sourcesByVisitor.get(visitorId) ?? new Set<string>();
    const hasWidgetSource = sources.has("widget");
    const inWidgetVisitors = visitorById.has(visitorId);
    const onlyTestSources =
      sources.size > 0 &&
      [...sources].every((s) => s === "dashboard" || s === "api");

    // Default: widget traffic only (source=widget OR known widget visitor with no test-only history)
    if (!includeTests) {
      if (onlyTestSources) continue;
      if (!hasWidgetSource && !inWidgetVisitors) continue;
      // Prefer requiring widget association
      if (!hasWidgetSource && inWidgetVisitors && sources.size > 0 && !hasWidgetSource) {
        continue;
      }
      if (!hasWidgetSource && !inWidgetVisitors) continue;
    }

    const primarySource: LeadsInboxRow["source"] = hasWidgetSource
      ? "widget"
      : onlyTestSources
        ? (([...sources][0] as "dashboard" | "api") ?? "unknown")
        : inWidgetVisitors
          ? "widget"
          : "unknown";

    if (filters.country) {
      const country =
        (profile.country as string | null) ??
        (visitorById.get(visitorId)?.country as string | null) ??
        null;
      if (country !== filters.country) continue;
    }

    const scoreRow = scoreByVisitor.get(visitorId) ?? null;
    if (filters.leadCategory && scoreRow?.lead_category !== filters.leadCategory) {
      continue;
    }
    if (
      filters.minScore != null &&
      (scoreRow?.score == null || Number(scoreRow.score) < filters.minScore)
    ) {
      continue;
    }

    let scoringBadge: LeadScoringBadge;
    if (scoreRow) {
      scoringBadge = "scored";
    } else if (visitorId && (hasWidgetSource || inWidgetVisitors)) {
      // Has visitor_id and widget association → can be queued for scoring
      scoringBadge = "scoring_pending";
    } else {
      scoringBadge = "not_trackable";
    }

    // Widget with visitor but sessions-off edge: still pending if visitor exists
    if (!scoreRow && primarySource === "widget" && !visitorId) {
      scoringBadge = "not_trackable";
    }

    const turn = latestTurnByVisitor.get(visitorId);
    const score = scoreRow ? Number(scoreRow.score) : null;
    const leadCategory = (scoreRow?.lead_category as string | null) ?? null;

    const row: LeadsInboxRow = {
      visitorId,
      name: (profile.name as string | null) ?? null,
      email,
      phone,
      phoneE164: (profile.phone_e164 as string | null) ?? null,
      country:
        (profile.country as string | null) ??
        (visitorById.get(visitorId)?.country as string | null) ??
        null,
      score,
      confidence: scoreRow ? Number(scoreRow.confidence ?? 0) : null,
      leadCategory,
      intent: turn?.intent ?? (profile.last_intent as string | null) ?? null,
      sentiment:
        turn?.sentiment ?? (profile.last_sentiment as string | null) ?? null,
      buyingStage:
        turn?.buying_stage ??
        (profile.last_buying_stage as string | null) ??
        null,
      lastQuestion: turn?.question_text ?? "—",
      updatedAt:
        (profile.updated_at as string) ||
        (scoreRow?.computed_at as string) ||
        new Date().toISOString(),
      actionable: isActionable({
        email,
        phone,
        score,
        leadCategory,
      }),
      scoringBadge,
      source: primarySource,
      leadStatus: (profile.lead_status as LeadStatus | null) ?? "new",
      leadStatusUpdatedAt: (profile.lead_status_updated_at as string | null) ?? null,
      leadNotes: (profile.lead_notes as string | null) ?? null,
    };

    leads.push(row);
  }

  leads.sort((a, b) => {
    const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return {
    leads: leads.slice(0, 100),
    totals: {
      contactsCaptured: leads.length,
      scoredLeads: leads.filter((l) => l.scoringBadge === "scored").length,
      uniqueVisitors: (visitors ?? []).length,
      scoringPending: leads.filter((l) => l.scoringBadge === "scoring_pending")
        .length,
      notTrackable: leads.filter((l) => l.scoringBadge === "not_trackable")
        .length,
    },
  };
}
