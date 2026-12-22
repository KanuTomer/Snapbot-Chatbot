"use server";

import { revalidatePath } from "next/cache";

import { requireStaffAdmin } from "@/lib/api/auth";
import { notifyAdmins } from "@/lib/notifications/admin-alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffInviteSchema, staffNameSchema } from "@/lib/validations/staff";
import type { ActionResult } from "@/types";

const TEAM_PATH = "/admin/team";
// Supabase has no "revoke all sessions" admin call; a long ban stops refresh
// tokens from working, and the staff check blocks any access token left over.
const DISABLED_BAN = "876000h";

export type StaffMember = {
  email: string;
  name: string | null;
  role: "admin" | "developer";
  createdAt: string;
  disabledAt: string | null;
  invitedBy: string | null;
  disabledBy: string | null;
};

async function authorize() {
  try {
    return { user: await requireStaffAdmin() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Forbidden" };
  }
}

/** Everyone on the staff list, with who invited or disabled them. */
export async function listStaffAction(): Promise<ActionResult<StaffMember[]>> {
  const auth = await authorize();
  if (!auth.user) return { success: false, error: auth.error };

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("staff")
    .select("email, display_name, role, created_at, disabled_at, invited_by, disabled_by")
    .order("created_at");
  if (error) return { success: false, error: error.message };

  // Someone without a team name shows their profile name, as the sidebar does.
  const accountIds = new Map<string, string>();
  await Promise.all(
    rows
      .filter((row) => !row.display_name)
      .map(async (row) => {
        const { data: id } = await admin.rpc("auth_user_id_for_email", { p_email: row.email });
        if (id) accountIds.set(row.email, id);
      })
  );

  const ids = [
    ...new Set([
      ...rows.flatMap((row) => [row.invited_by, row.disabled_by]).filter(Boolean),
      ...accountIds.values(),
    ]),
  ] as string[];
  const profileNames = new Map<string, string | null>();
  if (ids.length > 0) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name")
      .in("id", ids);
    for (const profile of profiles ?? []) {
      profileNames.set(profile.id, profile.full_name);
    }
  }
  const nameOf = (id: string | null) =>
    id ? (profileNames.has(id) ? profileNames.get(id) || "Unnamed account" : "Unknown") : null;
  const memberName = (row: { email: string; display_name: string | null }) => {
    const accountId = accountIds.get(row.email);
    return row.display_name || (accountId && profileNames.get(accountId)) || null;
  };

  return {
    success: true,
    data: rows.map((row) => ({
      email: row.email,
      name: memberName(row),
      role: row.role === "admin" ? "admin" : "developer",
      createdAt: row.created_at,
      disabledAt: row.disabled_at,
      invitedBy: nameOf(row.invited_by),
      disabledBy: nameOf(row.disabled_by),
    })),
  };
}

/**
 * Add someone to the staff list and email them an invitation link (they set
 * their own password). Someone who already has an account just gets access.
 */
export async function inviteStaffAction(
  formData: FormData
): Promise<ActionResult<{ invited: boolean }>> {
  const auth = await authorize();
  if (!auth.user) return { success: false, error: auth.error };

  const parsed = staffInviteSchema.safeParse({
    email: formData.get("email"),
    role: formData.get("role"),
    name: formData.get("name") ?? undefined,
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }
  const { email, role, name } = parsed.data;

  const admin = createAdminClient();
  const { error: insertError } = await admin
    .from("staff")
    .insert({ email, role, display_name: name, invited_by: auth.user.id });
  if (insertError) {
    return {
      success: false,
      error:
        insertError.code === "23505"
          ? "This person is already on the team list."
          : insertError.message,
    };
  }

  const { data: existingId } = await admin.rpc("auth_user_id_for_email", { p_email: email });
  if (!existingId) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appUrl}/auth/confirm`,
    });
    if (error || !data.user) {
      await admin.from("staff").delete().eq("email", email);
      return { success: false, error: error?.message ?? "Failed to send the invitation" };
    }
  }

  notifyAdmins({
    title: `${email} added to the team`,
    details: [
      ["Role", role === "admin" ? "Admin" : "Developer"],
      ...(name ? ([["Name", name]] as Array<[string, string]>) : []),
      ["Access", existingId ? "Has an account; access starts now" : "Invitation email sent"],
    ],
    actor: auth.user.email ?? null,
  });
  revalidatePath(TEAM_PATH);
  return { success: true, data: { invited: !existingId } };
}

/** Set the name shown for someone on the team list. Blank clears it. */
export async function updateStaffNameAction(
  email: string,
  name: string
): Promise<ActionResult> {
  const auth = await authorize();
  if (!auth.user) return { success: false, error: auth.error };

  const parsed = staffNameSchema.safeParse(name);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const { error } = await createAdminClient()
    .from("staff")
    .update({ display_name: parsed.data })
    .eq("email", email.trim().toLowerCase());
  if (error) return { success: false, error: error.message };

  revalidatePath(TEAM_PATH);
  return { success: true, data: undefined };
}

/** Disable or re-enable someone's access. Disabling also ends their sessions. */
export async function setStaffDisabledAction(
  email: string,
  disabled: boolean
): Promise<ActionResult> {
  const auth = await authorize();
  if (!auth.user) return { success: false, error: auth.error };

  const target = email.trim().toLowerCase();
  if (disabled && target === auth.user.email?.toLowerCase()) {
    return { success: false, error: "You can't disable your own access." };
  }

  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("staff")
    .update(
      disabled
        ? { disabled_at: new Date().toISOString(), disabled_by: auth.user.id }
        : { disabled_at: null, disabled_by: null }
    )
    .eq("email", target)
    .select("email")
    .maybeSingle();
  if (error) return { success: false, error: error.message };
  if (!row) return { success: false, error: "This person is not on the team list." };

  const { data: userId } = await admin.rpc("auth_user_id_for_email", { p_email: target });
  if (userId) {
    const { error: banError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: disabled ? DISABLED_BAN : "none",
    });
    if (banError) {
      console.error("Staff session update failed:", banError.message);
    }
  }

  notifyAdmins({
    title: disabled ? `${target} disabled` : `${target} re-enabled`,
    details: [
      ["Access", disabled ? "Signed out and can no longer use SnapBot" : "Can sign in again"],
    ],
    actor: auth.user.email ?? null,
  });
  revalidatePath(TEAM_PATH);
  return { success: true, data: undefined };
}
