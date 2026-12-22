"use server";

import { revalidatePath } from "next/cache";

import { requireStaffAdmin } from "@/lib/api/auth";
import { platformSettingsToRow } from "@/lib/chat/assistant-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { STALE_SETTINGS_MESSAGE } from "@/lib/utils/stale-save";
import {
  platformAssistantSettingsSchema,
  type PlatformAssistantSettings,
} from "@/lib/validations/assistant-settings";
import type { ActionResult } from "@/types";

/**
 * Save the sitewide reply style. `expectedUpdatedAt` is the version the page
 * loaded (null when there was no row); a save over a newer version is refused.
 */
export async function updatePlatformAssistantSettingsAction(
  input: PlatformAssistantSettings,
  expectedUpdatedAt: string | null
): Promise<ActionResult<{ settings: PlatformAssistantSettings; updatedAt: string }>> {
  try {
    await requireStaffAdmin();
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const parsed = platformAssistantSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const admin = createAdminClient();
  const row = { ...platformSettingsToRow(parsed.data), updated_at: new Date().toISOString() };
  const { data, error } = expectedUpdatedAt
    ? await admin
        .from("platform_assistant_settings")
        .update(row)
        .eq("id", true)
        .eq("updated_at", expectedUpdatedAt)
        .select("updated_at")
        .maybeSingle()
    : await admin
        .from("platform_assistant_settings")
        .insert({ id: true, ...row })
        .select("updated_at")
        .maybeSingle();
  // No matching row, or a row created elsewhere since the page loaded.
  if ((!error && !data) || error?.code === "23505") {
    return { success: false, error: STALE_SETTINGS_MESSAGE };
  }
  if (error || !data) {
    return { success: false, error: error?.message ?? "Failed to save settings" };
  }

  revalidatePath("/admin/ai/replies");
  return { success: true, data: { settings: parsed.data, updatedAt: data.updated_at } };
}
