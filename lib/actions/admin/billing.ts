"use server";

import { revalidatePath } from "next/cache";

import { encrypt } from "@/lib/crypto/encrypt";
import { activatePlanForUser } from "@/lib/billing/razorpay/subscriptions";
import { cancelSubscriptionById } from "@/lib/billing/razorpay/subscriptions";
import { requirePlatformAdmin } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult, ApiProvider } from "@/types";
import type { Json } from "@/types/database";
import {
  providerValidationErrorCode,
  validateProviderKey,
} from "@/lib/providers/validate-key";

export async function updateProviderKeyAction(
  provider: ApiProvider,
  apiKey: string
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  if (!apiKey.trim()) {
    return { success: false, error: "API key is required" };
  }

  try {
    await validateProviderKey(provider, apiKey);
  } catch (error) {
    const admin = createAdminClient();
    await admin
      .from("provider_configs")
      .update({
        active: false,
        validation_status: "invalid",
        last_validated_at: new Date().toISOString(),
        validation_error_code: providerValidationErrorCode(error),
      })
      .eq("provider", provider);
    return {
      success: false,
      error:
        error instanceof Error
          ? `${provider} key validation failed: ${error.message}`
          : `${provider} key validation failed`,
    };
  }

  const admin = createAdminClient();
  const encrypted = encrypt(apiKey.trim());

  const { error } = await admin.from("provider_configs").upsert(
    {
      provider,
      encrypted_key: encrypted,
      active: true,
      validation_status: "valid",
      last_validated_at: new Date().toISOString(),
      validation_error_code: null,
    },
    { onConflict: "provider" }
  );

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/provider-keys");
  return { success: true, data: undefined };
}

export async function updateSystemSettingAction(
  key: string,
  value: unknown
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("system_settings")
    .upsert({ key, value: value as Json }, { onConflict: "key" });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/settings");
  return { success: true, data: undefined };
}

export async function suspendUserAction(userId: string): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ suspended_at: new Date().toISOString() })
    .eq("id", userId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/users");
  return { success: true, data: undefined };
}

export async function unsuspendUserAction(userId: string): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ suspended_at: null })
    .eq("id", userId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/users");
  return { success: true, data: undefined };
}

export async function assignPlanAction(
  userId: string,
  planSlug: string
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { data: plan } = await admin
    .from("plans")
    .select("slug")
    .eq("slug", planSlug)
    .maybeSingle();

  if (!plan) {
    return { success: false, error: "Plan not found" };
  }

  await activatePlanForUser(userId, planSlug);

  revalidatePath("/admin/users");
  revalidatePath("/admin/subscriptions");
  return { success: true, data: undefined };
}

export async function togglePlanActiveAction(
  planId: string,
  active: boolean
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("plans")
    .update({ active })
    .eq("id", planId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/plans");
  return { success: true, data: undefined };
}

export type PlanUpdateInput = {
  name?: string;
  price_inr?: number;
  credits_monthly?: number;
  max_chatbots?: number;
  max_websites?: number;
  max_pages?: number;
  max_messages?: number;
  max_resyncs?: number;
  max_faq_generations?: number;
  trial_days?: number;
  max_team_members?: number;
  allow_custom_api?: boolean;
  allow_managed_api?: boolean;
  allow_white_label?: boolean;
  allow_api_access?: boolean;
};

export async function updatePlanAction(
  planId: string,
  updates: PlanUpdateInput
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("plans")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", planId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/plans");
  return { success: true, data: undefined };
}

export async function setProviderKeyActiveAction(
  provider: ApiProvider,
  active: boolean
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  if (active) {
    const { data: config } = await admin
      .from("provider_configs")
      .select("validation_status")
      .eq("provider", provider)
      .maybeSingle();
    if (config?.validation_status !== "valid") {
      return { success: false, error: "Validate this key before activating it" };
    }
  }
  const { error } = await admin
    .from("provider_configs")
    .update({ active })
    .eq("provider", provider);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/provider-keys");
  return { success: true, data: undefined };
}

export async function resetUserUsageAction(userId: string): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const now = new Date();
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  await admin
    .from("usage_tracking")
    .delete()
    .eq("user_id", userId)
    .eq("period", period);

  revalidatePath("/admin/usage");
  return { success: true, data: undefined };
}

export async function cancelSubscriptionAction(
  subscriptionId: string
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  try {
    await cancelSubscriptionById(subscriptionId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to cancel subscription";
    return { success: false, error: message };
  }

  revalidatePath("/admin/subscriptions");
  return { success: true, data: undefined };
}

export async function extendTrialAction(
  subscriptionId: string,
  days: number
): Promise<ActionResult> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  if (!Number.isFinite(days) || days < 1 || days > 90) {
    return { success: false, error: "Days must be between 1 and 90" };
  }

  const admin = createAdminClient();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("trial_ends_at, expires_at, status")
    .eq("id", subscriptionId)
    .maybeSingle();

  if (!sub) {
    return { success: false, error: "Subscription not found" };
  }

  const baseDate = sub.trial_ends_at
    ? new Date(sub.trial_ends_at)
    : sub.expires_at
      ? new Date(sub.expires_at)
      : new Date();

  baseDate.setUTCDate(baseDate.getUTCDate() + days);
  const iso = baseDate.toISOString();

  const updates =
    sub.status === "trialing"
      ? { trial_ends_at: iso, status: "trialing" as const }
      : { expires_at: iso, status: "active" as const };

  const { error } = await admin
    .from("subscriptions")
    .update(updates)
    .eq("id", subscriptionId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/subscriptions");
  return { success: true, data: undefined };
}
