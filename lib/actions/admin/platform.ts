"use server";

import { revalidatePath } from "next/cache";

import { encrypt } from "@/lib/crypto/encrypt";
import { requireStaffAdmin } from "@/lib/api/auth";
import { notifyAdmins } from "@/lib/notifications/admin-alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveApiKey } from "@/lib/providers/resolver";
import { syncDefaultModel } from "@/lib/providers/sync-default-model";
import type { ActionResult, ApiProvider } from "@/types";
import type { Json } from "@/types/database";
import {
  providerValidationErrorCode,
  validateProviderKey,
} from "@/lib/providers/validate-key";

const PROVIDER_NAMES: Record<string, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  firecrawl: "Firecrawl",
};
const providerName = (provider: string) => PROVIDER_NAMES[provider] ?? provider;

/** Points the default chat model at the provider that was just turned on. */
async function switchToProviderModel(
  provider: ApiProvider,
  loadKey: () => Promise<string>
): Promise<string | null> {
  if (provider === "firecrawl") return null;
  try {
    await syncDefaultModel(await loadKey());
    return null;
  } catch (error) {
    console.warn("[provider-keys] default model not updated", error);
    return "The key is on, but the default model couldn't be updated. Choose one below.";
  }
}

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
          ? `${providerName(provider)} key validation failed: ${error.message}`
          : `${providerName(provider)} key validation failed`,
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

  const modelError = await switchToProviderModel(provider, async () => apiKey.trim());
  notifyAdmins({ title: `${providerName(provider)} key replaced`, actor });
  revalidatePath("/admin/ai");
  if (modelError) return { success: false, error: modelError };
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

  const modelError = active ? await switchToProviderModel(provider, () => resolveApiKey("ai")) : null;
  notifyAdmins({
    title: `${providerName(provider)} key turned ${active ? "on" : "off"}`,
    details: active ? [] : [["Effect", "Features that use this key stop for every project."]],
    actor,
  });
  revalidatePath("/admin/ai");
  if (modelError) return { success: false, error: modelError };
  return { success: true, data: undefined };
}

