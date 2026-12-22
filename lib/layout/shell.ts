import { createAdminClient } from "@/lib/supabase/admin";
import { getUserOrganizations } from "@/lib/actions/organization";
import { getStaffRole } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { SidebarProject } from "@/components/layout/app-sidebar";

export type ShellData = {
  userEmail: string;
  userName: string | null;
  isAdmin: boolean;
  projects: SidebarProject[];
};

/**
 * What the app sidebar needs, or why the visitor can't have it (the layouts
 * redirect: signed out to login, not on the staff list to no-access).
 */
export async function loadShellData(): Promise<ShellData | "signed_out" | "no_access"> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "signed_out";

  const staffRole = await getStaffRole(supabase);
  if (!staffRole) return "no_access";

  const [{ data: staffRow }, { data: profile }, organizations] = await Promise.all([
    createAdminClient()
      .from("staff")
      .select("display_name")
      .eq("email", (user.email ?? "").toLowerCase())
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle(),
    getUserOrganizations(),
  ]);

  return {
    userEmail: user.email ?? "",
    userName: staffRow?.display_name || profile?.full_name || null,
    isAdmin: staffRole === "admin",
    projects: organizations.map((org) => ({
      id: org.id,
      name: org.name,
      analyticsEnabled: org.analytics_enabled === true,
    })),
  };
}
