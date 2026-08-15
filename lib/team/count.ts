import { createAdminClient } from "@/lib/supabase/admin";

export async function countOrgTeamSlots(orgId: string): Promise<number> {
  const admin = createAdminClient();

  const [{ count: memberCount }, { count: inviteCount }] = await Promise.all([
    admin
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId),
    admin
      .from("organization_invites")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("status", "pending"),
  ]);

  return (memberCount ?? 0) + (inviteCount ?? 0);
}
