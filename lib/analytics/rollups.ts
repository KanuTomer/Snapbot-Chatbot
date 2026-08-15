import { createAdminClient } from "@/lib/supabase/admin";
import { getConversationInsights } from "@/lib/analytics/insights";
import { getKbInsights } from "@/lib/analytics/kb-insights";
import { getQualificationAnalytics } from "@/lib/qualification/queries";
import type { Json } from "@/types/database";

export type DailyRollupMetrics = {
  totals: {
    analyzedTurns: number;
    demoRequests: number;
    pricingInterest: number;
    enterpriseLeads: number;
    actionableLeads: number;
    totalQuestions: number;
    returningVisitors: number;
    campaignsTracked: number;
  };
  leadCategories: Array<{ label: string; count: number }>;
  topCountries: Array<{ label: string; count: number; percentage: number }>;
};

export type RollupCronResult = { processed: number; failed: number };

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function computeDailyRollupMetrics(
  orgId: string,
  day: Date = new Date()
): Promise<DailyRollupMetrics> {
  const dayStart = startOfUtcDay(day);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000 - 1);

  const [qualification, insights] = await Promise.all([
    getQualificationAnalytics(orgId, {
      from: dayStart.toISOString(),
      to: dayEnd.toISOString(),
    }),
    getConversationInsights(orgId),
  ]);

  return {
    totals: {
      analyzedTurns: qualification.totals.analyzedTurns,
      demoRequests: qualification.totals.demoRequests,
      pricingInterest: qualification.totals.pricingInterest,
      enterpriseLeads: qualification.totals.enterpriseLeads,
      actionableLeads: qualification.totals.actionableLeads,
      totalQuestions: insights.totals.totalQuestions,
      returningVisitors: insights.totals.returningVisitors,
      campaignsTracked: insights.totals.campaignsTracked,
    },
    leadCategories: qualification.leadCategories,
    topCountries: insights.topCountries,
  };
}

/** Computes and upserts one analytics_daily_rollups row per organization. */
export async function runAnalyticsRollup(
  day: Date = new Date()
): Promise<RollupCronResult> {
  const admin = createAdminClient();
  const { data: organizations } = await admin.from("organizations").select("id");

  const dateKey = toDateKey(startOfUtcDay(day));
  let processed = 0;
  let failed = 0;

  for (const org of organizations ?? []) {
    try {
      const metrics = await computeDailyRollupMetrics(org.id, day);
      const { error } = await admin.from("analytics_daily_rollups").upsert(
        {
          organization_id: org.id,
          date: dateKey,
          metrics: metrics as unknown as Json,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id,date" }
      );
      if (error) throw error;
      processed += 1;
    } catch (error) {
      failed += 1;
      console.error("[analytics-rollup] failed for org", org.id, error);
    }
  }

  return { processed, failed };
}

/** Computes and upserts one kb_insights_snapshots row per organization. */
export async function runKbInsightsSnapshot(): Promise<RollupCronResult> {
  const admin = createAdminClient();
  const { data: organizations } = await admin.from("organizations").select("id");

  let processed = 0;
  let failed = 0;

  for (const org of organizations ?? []) {
    try {
      const insights = await getKbInsights(org.id);
      const { error } = await admin.from("kb_insights_snapshots").upsert(
        {
          organization_id: org.id,
          computed_at: new Date().toISOString(),
          payload: insights as unknown as Json,
        },
        { onConflict: "organization_id" }
      );
      if (error) throw error;
      processed += 1;
    } catch (error) {
      failed += 1;
      console.error("[kb-insights-snapshot] failed for org", org.id, error);
    }
  }

  return { processed, failed };
}
