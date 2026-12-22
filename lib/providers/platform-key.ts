import { decrypt } from "@/lib/crypto/encrypt";
import { createAdminClient } from "@/lib/supabase/admin";

import { localGeminiCredential } from "./local-dev";

export async function getPlatformGeminiKey(): Promise<string | null> {
  const local = localGeminiCredential();
  if (local) return local;

  const admin = createAdminClient();

  const { data } = await admin
    .from("provider_configs")
    .select("encrypted_key")
    .eq("provider", "gemini")
    .eq("active", true)
    .maybeSingle();

  if (data?.encrypted_key) {
    return decrypt(data.encrypted_key);
  }

  return null;
}
