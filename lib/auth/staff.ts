import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

export type StaffRole = "admin" | "developer";

/** Paths a signed-in non-staff user may still reach (sign-in links, the notice). */
const STAFF_EXEMPT_PREFIXES = ["/no-access", "/auth/"];

/** Old sign-up URLs. Accounts are invite-only, so they go to sign-in. */
export const SIGN_UP_PATHS = ["/register", "/signup"];

export function isStaffExemptPath(pathname: string): boolean {
  return STAFF_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isSignUpPath(pathname: string): boolean {
  return SIGN_UP_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

/**
 * The signed-in user's staff role, or null when they are not on the staff
 * list or have been disabled. Errors count as no access.
 */
export async function getStaffRole(
  supabase: SupabaseClient<Database>
): Promise<StaffRole | null> {
  const { data, error } = await supabase.rpc("current_staff_role");
  if (error) {
    console.warn("Staff check failed:", error.message);
    return null;
  }
  return data === "admin" || data === "developer" ? data : null;
}
