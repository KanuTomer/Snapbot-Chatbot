"use server";

import { revalidatePath } from "next/cache";

import { getOrgAccess } from "@/lib/api/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  filterSeenToApproved,
  normalizeApprovedWidgetOrigin,
} from "@/lib/widget/approved-origins";
import { checkOriginInstall, type InstallCheckResult } from "@/lib/widget/install-check";
import type { ActionResult } from "@/types";

export type WidgetLastSeen = {
  origin: string;
  firstSeenAt: string;
  lastSeenAt: string;
};

async function getMembership(orgId: string) {
  const supabase = await createClient();
  const access = await getOrgAccess(orgId);
  return { supabase, role: access?.role ?? null };
}

/** Replace the approved website addresses (owners and admins). */
export async function updateApprovedOriginsAction(
  orgId: string,
  origins: string[]
): Promise<ActionResult<{ approvedOrigins: string[] }>> {
  const { supabase, role } = await getMembership(orgId);
  if (!role || !["owner", "admin"].includes(role)) {
    return { success: false, error: "Only owners and admins can manage the widget" };
  }

  const normalized: string[] = [];
  for (const value of origins.map((origin) => origin.trim()).filter(Boolean)) {
    const origin = normalizeApprovedWidgetOrigin(value);
    if (!origin) {
      return {
        success: false,
        error: `"${value}" isn't a valid website address. Use https://example.com (no path); http is only allowed for localhost.`,
      };
    }
    if (!normalized.includes(origin)) normalized.push(origin);
  }
  if (normalized.length > 20) {
    return { success: false, error: "Add at most 20 website addresses." };
  }

  const updatedAt = new Date().toISOString();
  const { data: existing } = await supabase
    .from("widget_settings")
    .select("organization_id")
    .eq("organization_id", orgId)
    .maybeSingle();
  const { error } = existing
    ? await supabase
        .from("widget_settings")
        .update({ approved_origins: normalized, updated_at: updatedAt })
        .eq("organization_id", orgId)
    : await supabase
        .from("widget_settings")
        .insert({ organization_id: orgId, approved_origins: normalized, updated_at: updatedAt });
  if (error) return { success: false, error: error.message };

  revalidatePath(`/organizations/${orgId}`);
  revalidatePath(`/organizations/${orgId}/integration`);
  revalidatePath(`/organizations/${orgId}/widget`);
  return { success: true, data: { approvedOrigins: normalized } };
}

/**
 * Websites the widget has loaded on, most recent first. Only addresses that
 * are still approved are listed (a wildcard covers its subdomains); a removed
 * address keeps its old record but no longer shows as installed.
 */
export async function getWidgetLastSeen(orgId: string): Promise<WidgetLastSeen[]> {
  const { role } = await getMembership(orgId);
  if (!role) return [];

  const admin = createAdminClient();
  const [{ data }, { data: settings }] = await Promise.all([
    admin
      .from("widget_last_seen")
      .select("origin, first_seen_at, last_seen_at")
      .eq("organization_id", orgId)
      .order("last_seen_at", { ascending: false }),
    admin
      .from("widget_settings")
      .select("approved_origins")
      .eq("organization_id", orgId)
      .maybeSingle(),
  ]);
  const approved = settings?.approved_origins ?? [];
  return filterSeenToApproved(data ?? [], approved).map((row) => ({
    origin: row.origin,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
  }));
}

/** Fetch each approved site's home page and look for the install code. */
export async function checkSiteInstallAction(
  orgId: string
): Promise<ActionResult<InstallCheckResult[]>> {
  const { supabase, role } = await getMembership(orgId);
  if (!role) return { success: false, error: "You don't have access to this organization" };

  const [{ data: org }, { data: settings }] = await Promise.all([
    supabase.from("organizations").select("widget_key").eq("id", orgId).maybeSingle(),
    supabase
      .from("widget_settings")
      .select("approved_origins")
      .eq("organization_id", orgId)
      .maybeSingle(),
  ]);
  if (!org?.widget_key) return { success: false, error: "Create a Site ID first." };

  const origins = settings?.approved_origins ?? [];
  if (origins.length === 0) return { success: false, error: "Add a website address first." };

  const siteId = org.widget_key;
  return {
    success: true,
    data: await Promise.all(origins.map((origin) => checkOriginInstall(origin, siteId))),
  };
}
