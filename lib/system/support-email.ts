import { getSystemSetting } from "@/lib/billing/usage";

const FALLBACK_SUPPORT_EMAIL = "anshdubey3443@gmail.com";

export async function getSupportEmail(): Promise<string> {
  const raw = await getSystemSetting<unknown>("support_email", null);
  if (typeof raw === "string") {
    const trimmed = raw.replace(/"/g, "").trim();
    if (trimmed.includes("@")) return trimmed;
  }
  return process.env.SUPPORT_EMAIL ?? FALLBACK_SUPPORT_EMAIL;
}
