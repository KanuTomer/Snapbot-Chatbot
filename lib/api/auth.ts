import { createClient } from "@/lib/supabase/server";
import type { OrganizationRole } from "@/types";

export async function getAuthenticatedUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function requirePlatformAdmin() {
  const user = await getAuthenticatedUser();
  if (!user) {
    throw new Error("Unauthorized");
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("platform_role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.platform_role !== "admin") {
    throw new Error("Forbidden");
  }

  return { user, profile };
}

export async function verifyOrgMembership(
  orgId: string,
  userId: string
): Promise<{ role: OrganizationRole } | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();

  return data;
}

export async function verifyOrgMembershipAdmin(
  orgId: string,
  userId: string
): Promise<{ role: OrganizationRole } | null> {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  const { data } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();

  return data;
}
