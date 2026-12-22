import { getSystemSetting } from "@/lib/system/settings";

/**
 * The team's support address from Admin → Platform (or SUPPORT_EMAIL), or
 * null when neither is set. Admin alert emails are copied to it.
 */
export async function getSupportEmail(): Promise<string | null> {
  const raw = await getSystemSetting<unknown>("support_email", null);
  if (typeof raw === "string") {
    const trimmed = raw.replace(/"/g, "").trim();
    if (trimmed.includes("@")) return trimmed;
  }
  const fromEnv = process.env.SUPPORT_EMAIL?.trim();
  return fromEnv && fromEnv.includes("@") ? fromEnv : null;
}
