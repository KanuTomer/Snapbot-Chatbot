import { claimNotifyThenSend } from "@/lib/notifications/hot-lead";
import { isHotLeadNotificationsEnabled } from "@/lib/notifications/feature-flag";
import { isLeadScoreWorkerEnabled } from "@/lib/qualification/feature-flag";
import { computeLeadScore } from "@/lib/qualification/lead-score";
import type { QualificationAnalysis } from "@/lib/qualification/schema";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Phase 5+ fast-path: skip the periodic worker cycle for turns that already
 * show strong buying signals + a contact channel, and claim/notify right
 * away. Reuses the exact same `computeLeadScore` + `claimNotifyThenSend`
 * primitives the cron worker uses, so the two can never double-send —
 * `claimNotifyThenSend`'s optimistic concurrency check on
 * `lead_score_results.last_notified_category` is the single source of truth
 * for "has this visitor already been notified for this category".
 */

const DECISION_STAGE_PATTERN =
  /decision|purchas|closing|ready to (buy|sign|start)|sign(ing)?\s*up/i;

function hasStrongBuyingSignal(analysis: QualificationAnalysis): boolean {
  if (analysis.demoInterest || analysis.pricingInterest) return true;
  if (analysis.buyingStage && DECISION_STAGE_PATTERN.test(analysis.buyingStage)) {
    return true;
  }
  return false;
}

export type FastPathNotifyInput = {
  orgId: string;
  visitorId: string;
  sessionId?: string | null;
  conversationId?: string | null;
  analysis: QualificationAnalysis;
};

export async function maybeSendFastPathHotLeadNotification(
  input: FastPathNotifyInput
): Promise<void> {
  // Soft checks — both cheap, env-only reads. Real gating still happens
  // inside claimNotifyThenSend (telegram integration + notify threshold).
  if (!isLeadScoreWorkerEnabled() || !isHotLeadNotificationsEnabled()) return;
  if (!hasStrongBuyingSignal(input.analysis)) return;

  const admin = createAdminClient();

  const { data: profile } = await admin
    .from("visitor_profiles")
    .select(
      "email, phone, company, country, team_size, budget, timeline, current_solution, decision_maker"
    )
    .eq("organization_id", input.orgId)
    .eq("visitor_id", input.visitorId)
    .maybeSingle();

  const phone = profile?.phone ?? null;
  const email = profile?.email ?? null;
  if (!phone && !email) return;

  const [{ data: sessions }, { data: visitor }] = await Promise.all([
    admin
      .from("widget_sessions")
      .select("id")
      .eq("organization_id", input.orgId)
      .eq("visitor_id", input.visitorId),
    admin
      .from("widget_visitors")
      .select("is_returning")
      .eq("id", input.visitorId)
      .maybeSingle(),
  ]);

  const result = computeLeadScore({
    analysis: input.analysis,
    profile: {
      email,
      phone,
      company: profile?.company ?? null,
      country: profile?.country ?? null,
      team_size: profile?.team_size ?? null,
      budget: profile?.budget ?? null,
      timeline: profile?.timeline ?? null,
      current_solution: profile?.current_solution ?? null,
      decision_maker: profile?.decision_maker ?? null,
    },
    sessionCount: sessions?.length ?? 0,
    isReturningVisitor: Boolean(visitor?.is_returning),
  });

  if (result.leadCategory === "Cold") return;

  const { data: existingResult } = await admin
    .from("lead_score_results")
    .select("last_notified_category, last_notified_at")
    .eq("organization_id", input.orgId)
    .eq("visitor_id", input.visitorId)
    .maybeSingle();

  const previousNotifiedCategory = existingResult?.last_notified_category ?? null;

  // Nothing new to claim — let the periodic worker keep the score fresh.
  if (previousNotifiedCategory === result.leadCategory) return;

  const computedAt = new Date().toISOString();

  // Upsert (not delete+insert) — this can race with a concurrent worker
  // cycle, and the unique (organization_id, visitor_id) index makes upsert
  // the safe choice here.
  await admin.from("lead_score_results").upsert(
    {
      organization_id: input.orgId,
      visitor_id: input.visitorId,
      session_id: input.sessionId ?? null,
      conversation_id: input.conversationId ?? null,
      score: result.score,
      confidence: result.confidence,
      lead_category: result.leadCategory,
      reason: result.reason,
      positive_signals: result.positiveSignals,
      negative_signals: result.negativeSignals,
      missing_qualification_data: result.missingQualificationData,
      model_version: result.modelVersion,
      last_notified_category: previousNotifiedCategory,
      last_notified_at: existingResult?.last_notified_at ?? null,
      computed_at: computedAt,
    },
    { onConflict: "organization_id,visitor_id" }
  );

  await claimNotifyThenSend({
    organizationId: input.orgId,
    visitorId: input.visitorId,
    leadCategory: result.leadCategory,
    previousNotifiedCategory,
    score: result.score,
    confidence: result.confidence,
    reason: result.reason,
  });
}
