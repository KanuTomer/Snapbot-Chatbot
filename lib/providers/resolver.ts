import type { ApiProvider } from "@/types";

import { decrypt } from "@/lib/crypto/encrypt";
import { createAdminClient } from "@/lib/supabase/admin";

import { localGeminiCredential } from "./local-dev";
import { ProviderError } from "./provider-error";

async function resolvePlatformKey(provider: ApiProvider): Promise<string> {
  if (provider === "gemini") {
    const local = localGeminiCredential();
    if (local) return local;
  }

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

/** Provider keys are platform-wide (Admin → Provider Keys). */
export async function resolveApiKey(provider: ApiProvider): Promise<string> {
  return resolvePlatformKey(provider);
}
