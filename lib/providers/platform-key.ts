import { decrypt } from "@/lib/crypto/encrypt";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getPlatformGeminiKey(): Promise<string | null> {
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
