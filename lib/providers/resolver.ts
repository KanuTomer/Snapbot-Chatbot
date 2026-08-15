import type { ApiProvider } from "@/types";

import { decrypt } from "@/lib/crypto/encrypt";
import { isByokGeminiPlan } from "@/lib/billing/byok";
import { createAdminClient } from "@/lib/supabase/admin";

import { getSubscription } from "../billing/usage";
import { ProviderError } from "./provider-error";

async function resolvePlatformKey(provider: ApiProvider): Promise<string> {
  const admin = createAdminClient();

  const { data: platformKey } = await admin
    .from("provider_configs")
    .select("encrypted_key")
    .eq("provider", provider)
    .eq("active", true)
    .maybeSingle();

  if (platformKey?.encrypted_key) {
    return decrypt(platformKey.encrypted_key);
  }

  const label = provider === "gemini" ? "Gemini" : "Firecrawl";
  throw new ProviderError(
    provider,
    "key_resolution",
    new Error(
      `${label} platform API key is not configured. Add an active key in Admin → Provider Keys.`
    )
  );
}

export async function resolveApiKey(
  userId: string | null | undefined,
  provider: ApiProvider
): Promise<string> {
  if (provider === "firecrawl") {
    return resolvePlatformKey("firecrawl");
  }

  if (userId) {
    const sub = await getSubscription(userId);
    if (sub && isByokGeminiPlan(sub.plan)) {
      const admin = createAdminClient();
      const { data: userKey } = await admin
        .from("user_api_keys")
        .select("encrypted_key")
        .eq("user_id", userId)
        .eq("provider", "gemini")
        .eq("active", true)
        .maybeSingle();

      if (userKey?.encrypted_key) {
        return decrypt(userKey.encrypted_key);
      }

      throw new ProviderError(
        "gemini",
        "key_resolution",
        new Error(
          "No Gemini API key configured. Add your key in Settings → API Keys."
        )
      );
    }
  }

  return resolvePlatformKey("gemini");
}

export async function userHasActiveKey(
  userId: string,
  provider: ApiProvider
): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("user_api_keys")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", provider)
    .eq("active", true)
    .maybeSingle();
  return Boolean(data);
}
