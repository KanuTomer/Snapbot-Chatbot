import type { Plan } from "@/types";

import { createAdminClient } from "@/lib/supabase/admin";

import { getSubscription } from "./usage";

export function isByokGeminiPlan(
  plan: Pick<Plan, "allow_custom_api" | "allow_managed_api">
): boolean {
  return plan.allow_custom_api && !plan.allow_managed_api;
}

export async function userHasGeminiKey(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("user_api_keys")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", "gemini")
    .eq("active", true)
    .maybeSingle();
  return Boolean(data);
}

export async function needsByokSetup(userId: string): Promise<boolean> {
  const sub = await getSubscription(userId);
  if (!sub || !isByokGeminiPlan(sub.plan)) {
    return false;
  }

  return !(await userHasGeminiKey(userId));
}

export async function isByokPlan(userId: string): Promise<boolean> {
  const sub = await getSubscription(userId);
  return sub ? isByokGeminiPlan(sub.plan) : false;
}
