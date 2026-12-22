import { createAdminClient } from "@/lib/supabase/admin";

export async function getSystemSetting<T>(key: string, fallback: T): Promise<T> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (!data?.value) return fallback;
  return data.value as T;
}

export async function isMaintenanceMode(): Promise<boolean> {
  const value = await getSystemSetting<boolean | string>("maintenance_mode", false);
  return value === true || value === "true";
}
