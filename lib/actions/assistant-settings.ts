"use server";

import { revalidatePath } from "next/cache";

import { getOrgAccess } from "@/lib/api/auth";
import { orgSettingsToRow } from "@/lib/chat/assistant-settings";
import { createClient } from "@/lib/supabase/server";
import { STALE_SETTINGS_MESSAGE } from "@/lib/utils/stale-save";
import {
  orgAssistantSettingsSchema,
  type OrgAssistantSettings,
} from "@/lib/validations/assistant-settings";
import type { ActionResult } from "@/types";

/**
 * Save an org's assistant overrides. Any active staff member (also enforced
 * by RLS). `expectedUpdatedAt` is the version the page loaded (null when the org
 * had no row); a save over a newer version is refused.
 */
export async function updateOrgAssistantSettingsAction(
  orgId: string,
  input: OrgAssistantSettings,
  expectedUpdatedAt: string | null
): Promise<ActionResult<{ settings: OrgAssistantSettings; updatedAt: string }>> {
  if (!(await getOrgAccess(orgId))) {
    return { success: false, error: "You don't have access to this organization" };
  }
  const supabase = await createClient();

  const parsed = orgAssistantSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const row = { ...orgSettingsToRow(parsed.data), updated_at: new Date().toISOString() };
  const { data, error } = expectedUpdatedAt
    ? await supabase
        .from("organization_assistant_settings")
        .update(row)
        .eq("organization_id", orgId)
        .eq("updated_at", expectedUpdatedAt)
        .select("updated_at")
        .maybeSingle()
    : await supabase
        .from("organization_assistant_settings")
        .insert({ organization_id: orgId, ...row })
        .select("updated_at")
        .maybeSingle();
  // No matching row, or a row created elsewhere since the page loaded.
  if ((!error && !data) || error?.code === "23505") {
    return { success: false, error: STALE_SETTINGS_MESSAGE };
  }
  if (error || !data) {
    return { success: false, error: error?.message ?? "Failed to save settings" };
  }

  revalidatePath(`/organizations/${orgId}/assistant`);
  revalidatePath(`/organizations/${orgId}`);
  return { success: true, data: { settings: parsed.data, updatedAt: data.updated_at } };
}
