import { decrypt } from "@/lib/crypto/encrypt";
import { createAdminClient } from "@/lib/supabase/admin";

import { localGeminiCredential } from "./local-dev";

/** The active AI key: Gemini or OpenAI, never both. */
export async function getPlatformAiKey(): Promise<string | null> {
  const local = localGeminiCredential();
  if (local) return local;

  const admin = createAdminClient();

  const { data } = await admin
    .from("provider_configs")
    .select("encrypted_key")
    .in("provider", ["gemini", "openai"])
    .eq("active", true)
    .limit(1)
    .maybeSingle();

  if (data?.encrypted_key) {
    return decrypt(data.encrypted_key);
  }

  return null;
}
