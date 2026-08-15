"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  assertUsageAllowed,
  isUsageLimitError,
} from "@/lib/billing/enforcement";
import { getBillingUserForOrg } from "@/lib/billing/usage";
import { sendInviteEmail } from "@/lib/email/send-invite";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  inviteMemberSchema,
  updateMemberRoleSchema,
} from "@/lib/validations/team";
import type { ActionResult, OrganizationRole } from "@/types";

const INVITE_TTL_DAYS = 7;

async function requireOrgManager(orgId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!data || !["owner", "admin"].includes(data.role)) {
    return null;
  }

  return data;
}

async function requireOrgOwner(orgId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();

  if (data?.role !== "owner") return null;
  return data;
}

export async function getOrgTeam(orgId: string) {
  const admin = createAdminClient();

  const { data: members } = await admin
    .from("organization_members")
    .select("id, user_id, role, created_at")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: true });

  const userIds = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = userIds.length
    ? await admin.from("profiles").select("id, full_name").in("id", userIds)
    : { data: [] };

  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p.full_name])
  );

  const { data: invites } = await admin
    .from("organization_invites")
    .select("id, email, role, status, expires_at, created_at")
    .eq("organization_id", orgId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  return {
    members:
      members?.map((m) => ({
        id: m.id,
        userId: m.user_id,
        role: m.role as OrganizationRole,
        fullName: profileMap.get(m.user_id) ?? null,
        createdAt: m.created_at,
      })) ?? [],
    invites: invites ?? [],
  };
}

export async function getInviteByToken(token: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("organization_invites")
    .select("id, email, role, status, expires_at, organization_id")
    .eq("token", token)
    .maybeSingle();

  if (!data) return null;

  const { data: org } = await admin
    .from("organizations")
    .select("name")
    .eq("id", data.organization_id)
    .maybeSingle();

  return {
    id: data.id,
    email: data.email,
    role: data.role,
    status: data.status,
    expiresAt: data.expires_at,
    orgId: data.organization_id,
    orgName: org?.name ?? "Organization",
  };
}

export async function inviteMemberAction(
  orgId: string,
  formData: FormData
): Promise<ActionResult> {
  const parsed = inviteMemberSchema.safeParse({
    email: formData.get("email"),
    role: formData.get("role") ?? "member",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const access = await requireOrgManager(orgId, user.id);
  if (!access) {
    return { success: false, error: "You do not have permission to invite members" };
  }

  if (access.role === "admin" && parsed.data.role === "admin") {
    return { success: false, error: "Only owners can invite admins" };
  }

  const email = parsed.data.email.toLowerCase().trim();
  const billingUserId = await getBillingUserForOrg(orgId);

  try {
    await assertUsageAllowed(billingUserId, "invite_member", { orgId });
  } catch (error) {
    if (isUsageLimitError(error)) {
      return { success: false, error: error.message, code: error.code };
    }
    throw error;
  }

  const admin = createAdminClient();

  const { data: org } = await admin
    .from("organizations")
    .select("name")
    .eq("id", orgId)
    .single();

  if (!org) {
    return { success: false, error: "Organization not found" };
  }

  const { data: authUsers } = await admin.auth.admin.listUsers();
  const existingUser = authUsers.users.find(
    (u) => u.email?.toLowerCase() === email
  );

  if (existingUser) {
    const { data: member } = await admin
      .from("organization_members")
      .select("id")
      .eq("organization_id", orgId)
      .eq("user_id", existingUser.id)
      .maybeSingle();

    if (member) {
      return { success: false, error: "This user is already a member" };
    }
  }

  const { data: pendingInvite } = await admin
    .from("organization_invites")
    .select("id")
    .eq("organization_id", orgId)
    .eq("email", email)
    .eq("status", "pending")
    .maybeSingle();

  if (pendingInvite) {
    return { success: false, error: "An invite is already pending for this email" };
  }

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + INVITE_TTL_DAYS);

  const { error } = await admin.from("organization_invites").insert({
    organization_id: orgId,
    email,
    role: parsed.data.role,
    token,
    invited_by: user.id,
    expires_at: expiresAt.toISOString(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const inviteUrl = `${appUrl}/invite/${token}`;
  const emailResult = await sendInviteEmail(email, org.name, inviteUrl);

  if (!emailResult.ok) {
    return {
      success: false,
      error: emailResult.error ?? "Invite created but email failed to send",
    };
  }

  revalidatePath(`/organizations/${orgId}/team`);

  return {
    success: true,
    data: undefined,
    warning: emailResult.devMode
      ? `Invite created. Email not sent (configure RESEND_API_KEY). Link: ${inviteUrl}`
      : undefined,
  };
}

export async function acceptInviteAction(token: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    redirect(`/login?redirectTo=${encodeURIComponent(`/invite/${token}`)}`);
  }

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("organization_invites")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (!invite || invite.status !== "pending") {
    return { success: false, error: "Invite not found or already handled" };
  }

  if (new Date(invite.expires_at) < new Date()) {
    await admin
      .from("organization_invites")
      .update({ status: "expired" })
      .eq("id", invite.id);
    return { success: false, error: "This invite has expired" };
  }

  if (user.email!.toLowerCase() !== invite.email.toLowerCase()) {
    return {
      success: false,
      error: `Sign in as ${invite.email} to accept this invite`,
    };
  }

  const { data: existing } = await admin
    .from("organization_members")
    .select("id")
    .eq("organization_id", invite.organization_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    const { error: memberError } = await admin
      .from("organization_members")
      .insert({
        organization_id: invite.organization_id,
        user_id: user.id,
        role: invite.role,
      });

    if (memberError) {
      return { success: false, error: memberError.message };
    }
  }

  await admin
    .from("organization_invites")
    .update({ status: "accepted" })
    .eq("id", invite.id);

  revalidatePath(`/organizations/${invite.organization_id}/team`);
  redirect(`/organizations/${invite.organization_id}`);
}

export async function declineInviteAction(
  token: string
): Promise<ActionResult> {
  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("organization_invites")
    .select("id, status")
    .eq("token", token)
    .maybeSingle();

  if (!invite || invite.status !== "pending") {
    return { success: false, error: "Invite not found" };
  }

  await admin
    .from("organization_invites")
    .update({ status: "declined" })
    .eq("id", invite.id);

  return { success: true, data: undefined };
}

export async function cancelInviteAction(
  orgId: string,
  inviteId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const access = await requireOrgManager(orgId, user.id);
  if (!access) {
    return { success: false, error: "Permission denied" };
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("organization_invites")
    .delete()
    .eq("id", inviteId)
    .eq("organization_id", orgId)
    .eq("status", "pending");

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/team`);
  return { success: true, data: undefined };
}

export async function removeMemberAction(
  orgId: string,
  memberId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const owner = await requireOrgOwner(orgId, user.id);
  if (!owner) {
    return { success: false, error: "Only the owner can remove members" };
  }

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("organization_members")
    .select("id, role, user_id")
    .eq("id", memberId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!target) {
    return { success: false, error: "Member not found" };
  }

  if (target.role === "owner") {
    const { count } = await admin
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("role", "owner");

    if ((count ?? 0) <= 1) {
      return { success: false, error: "Cannot remove the only owner" };
    }
  }

  const { error } = await admin
    .from("organization_members")
    .delete()
    .eq("id", memberId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/team`);
  return { success: true, data: undefined };
}

export async function updateMemberRoleAction(
  orgId: string,
  memberId: string,
  formData: FormData
): Promise<ActionResult> {
  const parsed = updateMemberRoleSchema.safeParse({
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const owner = await requireOrgOwner(orgId, user.id);
  if (!owner) {
    return { success: false, error: "Only the owner can change roles" };
  }

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("organization_members")
    .select("role")
    .eq("id", memberId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (!target) {
    return { success: false, error: "Member not found" };
  }

  if (target.role === "owner") {
    return { success: false, error: "Cannot change the owner's role" };
  }

  const { error } = await admin
    .from("organization_members")
    .update({ role: parsed.data.role })
    .eq("id", memberId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}/team`);
  return { success: true, data: undefined };
}
