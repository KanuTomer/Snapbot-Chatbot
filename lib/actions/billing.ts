"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { setAutoRenewForUser } from "@/lib/billing/razorpay/subscriptions";
import type { ActionResult } from "@/types";

export async function toggleAutoRenewAction(
  enabled: boolean
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    await setAutoRenewForUser(user.id, enabled);
    revalidatePath("/billing");
    return { success: true, data: undefined };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update auto-renew";
    return { success: false, error: message };
  }
}
