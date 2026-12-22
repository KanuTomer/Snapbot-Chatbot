"use server";

import { revalidatePath } from "next/cache";

import { getOrgAccess } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";

/** Returns the user id when they are staff with access to the organization. */
async function requireSpendManager(orgId: string): Promise<string | null> {
  if (!(await getOrgAccess(orgId))) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** Chooses manual or monthly spend cycles. */
export async function updateSpendCycleAction(
  orgId: string,
  mode: "manual" | "monthly",
  day: number
): Promise<ActionResult> {
  const userId = await requireSpendManager(orgId);
  if (!userId) {
    return { success: false, error: "You do not have permission to manage spend tracking" };
  }
  if (!Number.isInteger(day) || day < 1 || day > 28) {
    return { success: false, error: "Choose a day from 1 to 28" };
  }

  const { error } = await createAdminClient().from("org_spend_settings").upsert({
    organization_id: orgId,
    cycle_mode: mode,
    cycle_day: day,
    updated_at: new Date().toISOString(),
    updated_by: userId,
  });
  if (error) return { success: false, error: error.message };

  revalidatePath(`/organizations/${orgId}/spend`);
  revalidatePath("/organizations");
  return { success: true, data: undefined };
}

/** Starts a new spend cycle from zero. Usage records are kept. Admins only. */
export async function clearSpendAction(orgId: string): Promise<ActionResult> {
  const userId = await requireSpendManager(orgId);
  const access = await getOrgAccess(orgId);
  if (!userId || access?.role !== "owner") {
    return { success: false, error: "Only SnapBot admins can clear spend" };
  }

  const { error } = await createAdminClient()
    .from("org_spend_clears")
    .insert({ organization_id: orgId, cleared_by: userId });
  if (error) return { success: false, error: error.message };

  revalidatePath(`/organizations/${orgId}/spend`);
  revalidatePath("/organizations");
  return { success: true, data: undefined };
}

/** Starts (or resumes) spend tracking: opens a new tracking window. */
export async function startSpendTrackingAction(
  orgId: string
): Promise<ActionResult> {
  const userId = await requireSpendManager(orgId);
  if (!userId) {
    return { success: false, error: "You do not have permission to manage spend tracking" };
  }

  const { error } = await createAdminClient()
    .from("org_spend_windows")
    .insert({ organization_id: orgId, started_by: userId });

  // 23505: a window is already running (one open window per organization).
  if (error && error.code !== "23505") {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/spend`);
  revalidatePath("/organizations");
  return { success: true, data: undefined };
}

/** Pauses spend tracking: closes the running window. */
export async function pauseSpendTrackingAction(
  orgId: string
): Promise<ActionResult> {
  const userId = await requireSpendManager(orgId);
  if (!userId) {
    return { success: false, error: "You do not have permission to manage spend tracking" };
  }

  const { error } = await createAdminClient()
    .from("org_spend_windows")
    .update({ paused_at: new Date().toISOString(), paused_by: userId })
    .eq("organization_id", orgId)
    .is("paused_at", null);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/spend`);
  revalidatePath("/organizations");
  return { success: true, data: undefined };
}
