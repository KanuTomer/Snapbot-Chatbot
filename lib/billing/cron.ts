import { createAdminClient } from "@/lib/supabase/admin";
import { pruneExpiredAnswerCache } from "@/lib/chat/answer-cache";

import { addBillingInterval } from "./period";
import { resetMonthlyCredits } from "./usage";
import { cleanupRateLimitBuckets } from "@/lib/api/rate-limit";

export type BillingCronResult = {
  trialsExpired: number;
  paidExpired: number;
  graceExpired: number;
  creditsReset: number;
  pastDueMarked: number;
  rateLimitBucketsCleaned: number;
  answerCachePruned: number;
};

export async function runBillingCron(): Promise<BillingCronResult> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const result: BillingCronResult = {
    trialsExpired: 0,
    paidExpired: 0,
    graceExpired: 0,
    creditsReset: 0,
    pastDueMarked: 0,
    rateLimitBucketsCleaned: 0,
    answerCachePruned: 0,
  };

  const { data: expiredTrials } = await admin
    .from("subscriptions")
    .update({ status: "expired" })
    .eq("status", "trialing")
    .lt("trial_ends_at", now)
    .select("id");

  result.trialsExpired = expiredTrials?.length ?? 0;

  const { data: expiredPaid } = await admin
    .from("subscriptions")
    .update({ status: "expired" })
    .eq("status", "active")
    .eq("auto_renew", false)
    .lt("expires_at", now)
    .select("id");

  result.paidExpired = expiredPaid?.length ?? 0;

  const { data: expiredGrace } = await admin
    .from("subscriptions")
    .update({ status: "expired" })
    .eq("status", "past_due")
    .lt("grace_ends_at", now)
    .select("id");

  result.graceExpired = expiredGrace?.length ?? 0;

  const { data: overdueRenewals } = await admin
    .from("subscriptions")
    .update({
      status: "past_due",
      grace_ends_at: new Date(Date.now() + 3 * 86400000).toISOString(),
    })
    .eq("status", "active")
    .eq("auto_renew", true)
    .lt("expires_at", now)
    .select("id");

  result.pastDueMarked = overdueRenewals?.length ?? 0;

  const { data: subsForReset } = await admin
    .from("subscriptions")
    .select("user_id, billing_period_start, plan:plans(billing_interval, credits_monthly)")
    .eq("status", "active")
    .not("billing_period_start", "is", null);

  for (const sub of subsForReset ?? []) {
    if (!sub.billing_period_start) continue;

    const plan = Array.isArray(sub.plan) ? sub.plan[0] : sub.plan;
    if (!plan) continue;

    const periodStart = new Date(sub.billing_period_start);
    const nextPeriod = addBillingInterval(
      periodStart,
      plan.billing_interval ?? "month"
    );

    if (nextPeriod <= new Date()) {
      await resetMonthlyCredits(sub.user_id);
      result.creditsReset += 1;
    }
  }

  result.rateLimitBucketsCleaned = await cleanupRateLimitBuckets();
  result.answerCachePruned = await pruneExpiredAnswerCache();

  return result;
}
