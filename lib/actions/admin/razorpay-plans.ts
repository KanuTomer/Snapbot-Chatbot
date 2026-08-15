"use server";

import { revalidatePath } from "next/cache";

import { requirePlatformAdmin } from "@/lib/api/auth";
import { syncAllRazorpayPlans } from "@/lib/billing/razorpay/subscriptions";
import type { ActionResult } from "@/types";

export async function syncRazorpayPlansAction(): Promise<
  ActionResult<{ plans: { slug: string; razorpayPlanId: string }[] }>
> {
  try {
    await requirePlatformAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  try {
    const plans = await syncAllRazorpayPlans();
    revalidatePath("/admin/plans");
    return { success: true, data: { plans } };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to sync Razorpay plans";
    return { success: false, error: message };
  }
}
