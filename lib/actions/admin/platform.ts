"use server";

import { revalidatePath } from "next/cache";

import { encrypt } from "@/lib/crypto/encrypt";
import { requireStaffAdmin } from "@/lib/api/auth";
import { notifyAdmins } from "@/lib/notifications/admin-alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult, ApiProvider } from "@/types";
import type { Json } from "@/types/database";
import {
  providerValidationErrorCode,
  validateProviderKey,
} from "@/lib/providers/validate-key";

const PROVIDER_NAMES: Record<string, string> = { gemini: "Gemini", firecrawl: "Firecrawl" };
const providerName = (provider: string) => PROVIDER_NAMES[provider] ?? provider;

export async function updateProviderKeyAction(
  provider: ApiProvider,
  apiKey: string
): Promise<ActionResult> {
  let actor: string | null;
  try {
    actor = (await requireStaffAdmin())?.email ?? null;
  } catch {
    return { success: false, error: "Forbidden" };
  }

  if (!apiKey.trim()) {
    return { success: false, error: "API key is required" };
  }

  try {
    await validateProviderKey(provider, apiKey);
  } catch (error) {
    // The rejected key was never saved, so leave the stored key (and its
    // status) alone: a typo or a transient provider error must not take the
    // platform key that every project depends on offline.
    console.warn(
      `[provider-keys] ${provider} replacement rejected: ${providerValidationErrorCode(error)}`
    );
    return {
      success: false,
      error:
        error instanceof Error
          ? `${provider} key validation failed: ${error.message}`
          : `${provider} key validation failed`,
    };
  }

  let encrypted: string;
  try {
    encrypted = encrypt(apiKey.trim());
  } catch {
    // Without ENCRYPTION_SECRET (e.g. a local dev server) the key cannot be
    // stored; report it instead of crashing the page.
    return {
      success: false,
      error:
        "Key is valid but cannot be saved: ENCRYPTION_SECRET is not configured on this server.",
    };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("provider_configs").upsert(
    {
      provider,
      encrypted_key: encrypted,
      active: true,
      validation_status: "valid",
      last_validated_at: new Date().toISOString(),
      validation_error_code: null,
    },
    { onConflict: "provider" }
  );

  if (error) {
    return { success: false, error: error.message };
  }

  notifyAdmins({ title: `${providerName(provider)} key replaced`, actor });
  revalidatePath("/admin/ai");
  return { success: true, data: undefined };
}

export async function updateSystemSettingAction(
  key: string,
  value: unknown
): Promise<ActionResult> {
  let actor: string | null;
  try {
    actor = (await requireStaffAdmin())?.email ?? null;
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("system_settings")
    .upsert({ key, value: value as Json }, { onConflict: "key" });

  if (error) {
    return { success: false, error: error.message };
  }

  if (key === "maintenance_mode") {
    notifyAdmins({
      title: value === true ? "Maintenance mode turned on" : "Maintenance mode turned off",
      details: [
        [
          "Effect",
          value === true
            ? "Every chatbot, import, indexing run and FAQ generation is paused."
            : "Chatbots and imports are running again.",
        ],
      ],
      actor,
    });
  } else if (key === "default_ai_model") {
    notifyAdmins({
      title: "Default chat model changed",
      details: [["New model", String(value)]],
      actor,
    });
  }

  // Default model shows on AI and keys; maintenance and support email on Platform.
  revalidatePath("/admin/ai");
  revalidatePath("/admin/platform");
  return { success: true, data: undefined };
}


export async function setProviderKeyActiveAction(
  provider: ApiProvider,
  active: boolean
): Promise<ActionResult> {
  let actor: string | null;
  try {
    actor = (await requireStaffAdmin())?.email ?? null;
  } catch {
    return { success: false, error: "Forbidden" };
  }

  const admin = createAdminClient();
  if (active) {
    const { data: config } = await admin
      .from("provider_configs")
      .select("validation_status")
      .eq("provider", provider)
      .maybeSingle();
    if (config?.validation_status !== "valid") {
      return { success: false, error: "Validate this key before activating it" };
    }
  }
  const { error } = await admin
    .from("provider_configs")
    .update({ active })
    .eq("provider", provider);

  if (error) {
    return { success: false, error: error.message };
  }

  notifyAdmins({
    title: `${providerName(provider)} key turned ${active ? "on" : "off"}`,
    details: active ? [] : [["Effect", "Features that use this key stop for every project."]],
    actor,
  });
  revalidatePath("/admin/ai");
  return { success: true, data: undefined };
}

