"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";

export async function generateWidgetKey(
  orgId: string
): Promise<ActionResult<{ widgetKey: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const { data: membership } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return { success: false, error: "Only owners and admins can manage the widget" };
  }

  const widgetKey = `wk_${randomBytes(24).toString("hex")}`;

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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: membership } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) return null;

  const { data: org } = await supabase
    .from("organizations")
    .select("widget_key")
    .eq("id", orgId)
    .maybeSingle();

  return org?.widget_key ?? null;
}
