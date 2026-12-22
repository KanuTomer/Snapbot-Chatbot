"use server";

import { revalidatePath } from "next/cache";

import { getOrgAccess } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";
import { newSiteId } from "@/lib/widget/site-id";
import type { ActionResult } from "@/types";

/**
 * Create the organization's Site ID, or rotate it. Any staff member can create
 * the first one; rotating cuts off every installed copy, so only staff admins
 * can do it.
 */
export async function generateWidgetKey(
  orgId: string
): Promise<ActionResult<{ widgetKey: string }>> {
  const access = await getOrgAccess(orgId);
  if (!access) {
    return { success: false, error: "You don't have access to this organization" };
  }

  const supabase = await createClient();
  if (access.role !== "owner") {
    const { data: org } = await supabase
      .from("organizations")
      .select("widget_key")
      .eq("id", orgId)
      .maybeSingle();
    if (org?.widget_key) {
      return { success: false, error: "Only SnapBot admins can rotate the Site ID" };
    }
  }

  const widgetKey = newSiteId();

  const { error } = await supabase
    .from("organizations")
    .update({ widget_key: widgetKey })
    .eq("id", orgId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}`);

  return { success: true, data: { widgetKey } };
}

export async function getOrganizationWidgetKey(
  orgId: string
): Promise<string | null> {
  if (!(await getOrgAccess(orgId))) return null;
  const supabase = await createClient();

  const { data: org } = await supabase
    .from("organizations")
    .select("widget_key")
    .eq("id", orgId)
    .maybeSingle();

  return org?.widget_key ?? null;
}
