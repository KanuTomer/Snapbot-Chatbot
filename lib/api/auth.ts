import { getStaffRole } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { OrganizationRole } from "@/types";

export async function getAuthenticatedUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** The signed-in user, who must be an active staff admin (the Admin section's actions). */
export async function requireStaffAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Unauthorized");
  }

  if ((await getStaffRole(supabase)) !== "admin") {
    throw new Error("Forbidden");
  }

  return user;
}

/**
 * The signed-in user's access to an organization. Organizations belong to the
 * workspace: every active staff member can work on every one. Staff admins act as
 * the org "owner" (delete it, rotate its Site ID, the analytics switch);
 * developers act as "admin". Null when signed out, not staff, or no such org.
 */
export async function getOrgAccess(
  orgId: string
): Promise<{ role: OrganizationRole } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const staffRole = await getStaffRole(supabase);
  if (!staffRole) return null;

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { data: org } = await createAdminClient()
    .from("organizations")
    .select("id")
    .eq("id", orgId)
    .maybeSingle();
  if (!org) return null;

  return { role: staffRole === "admin" ? "owner" : "admin" };
}

/** IDs of every organization the signed-in user can work on (all of them for staff). */
export async function listAccessibleOrgIds(): Promise<string[]> {
  const supabase = await createClient();
  if (!(await getStaffRole(supabase))) return [];

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { data } = await createAdminClient().from("organizations").select("id");
  return (data ?? []).map((org) => org.id);
}
