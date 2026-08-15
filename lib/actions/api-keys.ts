"use server";

import { revalidatePath } from "next/cache";

import { decrypt, encrypt, keyHint } from "@/lib/crypto/encrypt";
import { isByokGeminiPlan } from "@/lib/billing/byok";
import { getSubscription } from "@/lib/billing/usage";
import { listGeminiGenerativeModels } from "@/lib/gemini/list-models";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isValidChatModelId } from "@/lib/system/default-ai-model";
import { validateProviderKey } from "@/lib/providers/validate-key";
import type { ActionResult, ApiProvider } from "@/types";
import type { GeminiModelOption } from "@/lib/gemini/list-models";

export async function saveUserApiKeyAction(
  provider: ApiProvider,
  apiKey: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const sub = await getSubscription(user.id);
  if (!sub?.plan.allow_custom_api) {
    return {
      success: false,
      error: "Your plan does not support custom API keys",
    };
  }

  if (provider !== "gemini") {
    return {
      success: false,
      error: "Only Gemini API keys can be managed on your plan",
    };
  }

  if (!apiKey.trim()) {
    return { success: false, error: "API key is required" };
  }

  try {
    await validateProviderKey(provider, apiKey);
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? `Gemini key validation failed: ${error.message}`
          : "Gemini key validation failed",
    };
  }

  const { error } = await supabase.from("user_api_keys").upsert(
    {
      user_id: user.id,
      provider,
      encrypted_key: encrypt(apiKey.trim()),
      key_hint: keyHint(apiKey.trim()),
      active: true,
      validation_status: "valid",
      last_validated_at: new Date().toISOString(),
      validation_error_code: null,
    },
    { onConflict: "user_id,provider" }
  );

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/settings/api-keys");
  revalidatePath("/billing");
  revalidatePath("/onboarding/api-keys");
  revalidatePath("/dashboard");
  return { success: true, data: undefined };
}

export async function removeUserApiKeyAction(
  provider: ApiProvider
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const { error } = await supabase
    .from("user_api_keys")
    .delete()
    .eq("user_id", user.id)
    .eq("provider", provider);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/settings/api-keys");
  revalidatePath("/onboarding/api-keys");
  return { success: true, data: undefined };
}

export async function listGeminiModelsForUserAction(): Promise<
  ActionResult<GeminiModelOption[]>
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const sub = await getSubscription(user.id);
  if (!sub || !isByokGeminiPlan(sub.plan)) {
    return {
      success: false,
      error: "Your plan does not support custom API keys",
    };
  }

  const admin = createAdminClient();
  const { data: userKey } = await admin
    .from("user_api_keys")
    .select("encrypted_key")
    .eq("user_id", user.id)
    .eq("provider", "gemini")
    .eq("active", true)
    .maybeSingle();

  if (!userKey?.encrypted_key) {
    return {
      success: false,
      error: "Add your Gemini API key before selecting a model",
    };
  }

  try {
    const apiKey = decrypt(userKey.encrypted_key);
    const models = await listGeminiGenerativeModels(apiKey);
    return { success: true, data: models };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to load Gemini models",
    };
  }
}

export async function saveUserChatModelAction(
  modelId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  const sub = await getSubscription(user.id);
  if (!sub || !isByokGeminiPlan(sub.plan)) {
    return {
      success: false,
      error: "Your plan does not support custom API keys",
    };
  }

  const trimmed = modelId.trim();
  if (!isValidChatModelId(trimmed)) {
    return { success: false, error: "Invalid model id" };
  }

  const { data: existing } = await supabase
    .from("user_api_keys")
    .select("id")
    .eq("user_id", user.id)
    .eq("provider", "gemini")
    .eq("active", true)
    .maybeSingle();

  if (!existing) {
    return {
      success: false,
      error: "Add your Gemini API key before selecting a model",
    };
  }

  const { error } = await supabase
    .from("user_api_keys")
    .update({ chat_model: trimmed })
    .eq("user_id", user.id)
    .eq("provider", "gemini");

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/settings/api-keys");
  revalidatePath("/onboarding/api-keys");
  return { success: true, data: undefined };
}
