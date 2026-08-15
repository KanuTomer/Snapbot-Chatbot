import { createAdminClient } from "@/lib/supabase/admin";
import type { Plan, Subscription, UsageTracking } from "@/types";
import type { Json } from "@/types/database";

import { currentPeriod, PLAN_SLUGS } from "./constants";
import { billingPeriodKey } from "./period";

export type SubscriptionWithPlan = Subscription & { plan: Plan };

export async function getPlanBySlug(slug: string): Promise<Plan | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("plans")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  return data;
}

export async function getSubscription(
  userId: string
): Promise<SubscriptionWithPlan | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("subscriptions")
    .select("*, plan:plans(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;

  const plan = Array.isArray(data.plan) ? data.plan[0] : data.plan;
  if (!plan) return null;

  return { ...data, plan } as SubscriptionWithPlan;
}

export async function createTrialSubscription(userId: string): Promise<void> {
  const admin = createAdminClient();
  const plan = await getPlanBySlug(PLAN_SLUGS.freeTrial);
  if (!plan) return;

  const { data: existing } = await admin
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  if (existing) return;

  const adminTrialRaw = await getSystemSetting<number | string | null>(
    "trial_duration_days",
    null
  );
  const adminTrialDays = Number(adminTrialRaw);
  const trialDays =
    Number.isFinite(adminTrialDays) && adminTrialDays > 0
      ? adminTrialDays
      : plan.trial_days || 3;
  const trialEnds = new Date();
  trialEnds.setDate(trialEnds.getDate() + trialDays);

  const { error } = await admin.from("subscriptions").insert({
    user_id: userId,
    plan_id: plan.id,
    status: "trialing",
    trial_ends_at: trialEnds.toISOString(),
    credits_remaining: plan.credits_monthly,
  });

  if (error) throw new Error(error.message);
}

export async function getUsagePeriodForUser(userId: string): Promise<string> {
  const sub = await getSubscription(userId);
  return billingPeriodKey(sub);
}

export function isSubscriptionActive(sub: SubscriptionWithPlan): boolean {
  const now = new Date();

  if (sub.status === "expired") return false;

  if (sub.status === "active") {
    if (sub.expires_at && new Date(sub.expires_at) <= now) return false;
    return true;
  }

  if (sub.status === "trialing") {
    if (!sub.trial_ends_at) return true;
    return new Date(sub.trial_ends_at) > now;
  }

  if (sub.status === "past_due") {
    if (!sub.grace_ends_at) return false;
    return new Date(sub.grace_ends_at) > now;
  }

  if (sub.status === "cancelled" && sub.expires_at) {
    return new Date(sub.expires_at) > now;
  }

  return false;
}

export async function getUsageForPeriod(
  userId: string,
  period = currentPeriod()
): Promise<UsageTracking | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("usage_tracking")
    .select("*")
    .eq("user_id", userId)
    .eq("period", period)
    .maybeSingle();
  return data;
}

export type UsageField =
  | "messages_used"
  | "credits_used"
  | "pages_indexed"
  | "crawls_used"
  | "resyncs_used"
  | "faq_generations_used";

export async function incrementUsage(
  userId: string,
  field: UsageField,
  amount: number,
  period = currentPeriod()
): Promise<void> {
  const admin = createAdminClient();
  const existing = await getUsageForPeriod(userId, period);

  if (existing) {
    const updates: Record<string, number> = {
      messages_used: existing.messages_used,
      credits_used: Number(existing.credits_used),
      pages_indexed: existing.pages_indexed,
      crawls_used: existing.crawls_used,
      resyncs_used: existing.resyncs_used,
      faq_generations_used: existing.faq_generations_used,
    };
    updates[field] = (updates[field] ?? 0) + amount;

    await admin
      .from("usage_tracking")
      .update({
        messages_used: updates.messages_used,
        credits_used: updates.credits_used,
        pages_indexed: updates.pages_indexed,
        crawls_used: updates.crawls_used,
        resyncs_used: updates.resyncs_used,
        faq_generations_used: updates.faq_generations_used,
      })
      .eq("id", existing.id);
    return;
  }

  await admin.from("usage_tracking").insert({
    user_id: userId,
    period,
    messages_used: field === "messages_used" ? amount : 0,
    credits_used: field === "credits_used" ? amount : 0,
    pages_indexed: field === "pages_indexed" ? amount : 0,
    crawls_used: field === "crawls_used" ? amount : 0,
    resyncs_used: field === "resyncs_used" ? amount : 0,
    faq_generations_used: field === "faq_generations_used" ? amount : 0,
  });
}

export async function deductCredits(
  userId: string,
  amount: number,
  reason: string,
  metadata?: { orgId?: string; extra?: Record<string, unknown> }
): Promise<number> {
  const admin = createAdminClient();
  const sub = await getSubscription(userId);
  if (!sub) throw new Error("No subscription found");

  const balance = Number(sub.credits_remaining) - amount;
  const newBalance = Math.max(0, balance);

  await admin
    .from("subscriptions")
    .update({ credits_remaining: newBalance })
    .eq("id", sub.id);

  await admin.from("credit_transactions").insert({
    user_id: userId,
    amount: -amount,
    balance_after: newBalance,
    reason,
    organization_id: metadata?.orgId ?? null,
    metadata: (metadata?.extra ?? {}) as Json,
  });

  const period = await getUsagePeriodForUser(userId);
  await incrementUsage(userId, "credits_used", amount, period);

  return newBalance;
}

export async function addCredits(
  userId: string,
  amount: number,
  reason: string
): Promise<number> {
  const admin = createAdminClient();
  const sub = await getSubscription(userId);
  if (!sub) throw new Error("No subscription found");

  const newBalance = Number(sub.credits_remaining) + amount;

  await admin
    .from("subscriptions")
    .update({ credits_remaining: newBalance })
    .eq("id", sub.id);

  await admin.from("credit_transactions").insert({
    user_id: userId,
    amount,
    balance_after: newBalance,
    reason,
  });

  return newBalance;
}

export async function resetMonthlyCredits(userId: string): Promise<void> {
  const sub = await getSubscription(userId);
  if (!sub) return;

  const admin = createAdminClient();
  await admin
    .from("subscriptions")
    .update({ credits_remaining: sub.plan.credits_monthly })
    .eq("id", sub.id);
}

export async function countOwnedChatbots(userId: string): Promise<number> {
  const admin = createAdminClient();
  const { count } = await admin
    .from("organization_members")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "owner");
  return count ?? 0;
}

export async function countWebsitesForUser(userId: string): Promise<number> {
  const admin = createAdminClient();
  const { data: ownedOrgs } = await admin
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId)
    .eq("role", "owner");

  if (!ownedOrgs?.length) return 0;

  const orgIds = ownedOrgs.map((o) => o.organization_id);
  const { count } = await admin
    .from("import_jobs")
    .select("*", { count: "exact", head: true })
    .in("organization_id", orgIds);
  return count ?? 0;
}

export async function countWebsitesForOrg(orgId: string): Promise<number> {
  const admin = createAdminClient();
  const { count } = await admin
    .from("import_jobs")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", orgId);
  return count ?? 0;
}

export async function getBillingUserForOrg(orgId: string): Promise<string> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", orgId)
    .eq("role", "owner")
    .limit(1)
    .maybeSingle();

  if (!data) throw new Error("Organization owner not found");
  return data.user_id;
}

export async function getSystemSetting<T>(key: string, fallback: T): Promise<T> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (!data?.value) return fallback;
  return data.value as T;
}

export async function isMaintenanceMode(): Promise<boolean> {
  const value = await getSystemSetting<boolean | string>("maintenance_mode", false);
  return value === true || value === "true";
}

export async function isUserSuspended(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("suspended_at")
    .eq("id", userId)
    .maybeSingle();
  return Boolean(data?.suspended_at);
}
