import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The org's analytics switch (`organizations.analytics_enabled`). Off means no
 * conversation history, retrieval logs, AI qualification, visit/geo tracking,
 * lead fields or contact asks. A failed read (for example before the
 * migration is applied) keeps today's behaviour: on.
 */
export async function isOrgAnalyticsEnabled(orgId: string): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient()
      .from("organizations")
      .select("analytics_enabled")
      .eq("id", orgId)
      .maybeSingle();
    if (error || !data) return true;
    return (data as { analytics_enabled?: boolean | null }).analytics_enabled !== false;
  } catch {
    return true;
  }
}
