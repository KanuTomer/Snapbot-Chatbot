import { decrypt } from "@/lib/crypto/encrypt";
import { createAdminClient } from "@/lib/supabase/admin";

import { getPlatformAiKey } from "./platform-key";
import { ProviderError } from "./provider-error";

async function resolvePlatformKey(provider: "firecrawl"): Promise<string> {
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

  throw new ProviderError(
    provider,
    "key_resolution",
    new Error(
      "Firecrawl platform API key is not configured. Add an active key in Admin → AI and keys."
    )
  );
}

async function resolveAiKey(): Promise<string> {
  const key = await getPlatformAiKey();
  if (key) return key;
  throw new ProviderError(
    "gemini",
    "key_resolution",
    new Error("No AI provider API key is active. Add one in Admin → AI and keys.")
  );
}

/**
 * Provider keys are platform-wide (Admin → AI and keys). "ai" is whichever of
 * Gemini and OpenAI is active; the key itself says which one it is.
 */
export async function resolveApiKey(provider: "ai" | "firecrawl"): Promise<string> {
  return provider === "ai" ? resolveAiKey() : resolvePlatformKey(provider);
}
