import { isOrgAnalyticsEnabled } from "@/lib/analytics/org-switch";
import {
  orgSettingsFromRow,
  platformSettingsFromRow,
  resolveAssistantSettings,
  type EffectiveAssistantSettings,
} from "@/lib/chat/assistant-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  OrgAssistantSettings,
  PlatformAssistantSettings,
} from "@/lib/validations/assistant-settings";

/** Settings plus the row's `updated_at` (null with no row), for stale-save checks. */
export type VersionedSettings<T> = { settings: T; updatedAt: string | null };

/** Sitewide reply style. Server-only: the table is readable by platform admins alone. */
export async function getPlatformAssistantSettingsRecord(): Promise<
  VersionedSettings<PlatformAssistantSettings>
> {
  const { data } = await createAdminClient()
    .from("platform_assistant_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  return { settings: platformSettingsFromRow(data), updatedAt: data?.updated_at ?? null };
}

export async function getPlatformAssistantSettings(): Promise<PlatformAssistantSettings> {
  return (await getPlatformAssistantSettingsRecord()).settings;
}

/** An org's overrides; every field is `null` (inherit) when the org has none. */
export async function getOrgAssistantSettingsRecord(
  orgId: string
): Promise<VersionedSettings<OrgAssistantSettings>> {
  const { data } = await createAdminClient()
    .from("organization_assistant_settings")
    .select("*")
    .eq("organization_id", orgId)
    .maybeSingle();
  return { settings: orgSettingsFromRow(data), updatedAt: data?.updated_at ?? null };
}

export async function getOrgAssistantSettings(orgId: string): Promise<OrgAssistantSettings> {
  return (await getOrgAssistantSettingsRecord(orgId)).settings;
}

/** The settings a chat turn for this org runs with (same result as the prepare RPCs). */
export async function getEffectiveAssistantSettings(
  orgId: string
): Promise<EffectiveAssistantSettings> {
  const [platform, org, analyticsEnabled] = await Promise.all([
    getPlatformAssistantSettings(),
    getOrgAssistantSettings(orgId),
    isOrgAnalyticsEnabled(orgId),
  ]);
  return resolveAssistantSettings(platform, org, analyticsEnabled);
}
