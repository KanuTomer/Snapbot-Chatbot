"use server";

import { revalidatePath } from "next/cache";

import { getOrgAccess } from "@/lib/api/auth";
import { getStaffRole } from "@/lib/auth/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils/slug";
import { createOrganizationSchema } from "@/lib/validations/organization";
import { newSiteId } from "@/lib/widget/site-id";
import type { ActionResult, OrganizationWithRole } from "@/types";

/**
 * Every organization, for staff. Organizations belong to the workspace; staff
 * admins act as the org "owner", developers as "admin" (see getOrgAccess).
 */
export async function getUserOrganizations(): Promise<OrganizationWithRole[]> {
  const supabase = await createClient();
  const staffRole = await getStaffRole(supabase);
  if (!staffRole) return [];

  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("id, name, slug, analytics_enabled, created_at, updated_at")
    .order("created_at", { ascending: true });
  if (error || !data) return [];

  const role = staffRole === "admin" ? "owner" : "admin";
  return data.map((org) => ({ ...org, role }));
}

export async function createOrganizationAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  const parsed = createOrganizationSchema.safeParse({
    name: formData.get("name"),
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

  const baseSlug = slugify(parsed.data.name);
  const admin = createAdminClient();
  const { data: creation, error: orgError } = await admin.rpc(
    "create_organization_for_user",
    {
      p_authenticated_user_id: user.id,
      p_org_name: parsed.data.name,
      p_base_slug: baseSlug,
    }
  );
  const result =
    creation && typeof creation === "object" && !Array.isArray(creation)
      ? (creation as {
          created?: boolean;
          organizationId?: string;
          reason?: string;
        })
      : null;

  if (orgError || !result?.created || !result.organizationId) {
    const messages: Record<string, string> = {
      maintenance: "The platform is temporarily under maintenance. Please try again later.",
      account_unavailable: "Only active SnapBot staff can create organizations.",
      invalid_input: "Invalid organization name.",
      slug_unavailable: "Could not create a unique organization address.",
    };
    return {
      success: false,
      error:
        orgError?.message ??
        messages[String(result?.reason)] ??
        "Failed to create organization",
    };
  }

  // Every project gets its Site ID up front, so Install shows the code as soon
  // as an address is added. If this fails, Install still offers "Create Site ID".
  const { error: siteIdError } = await admin
    .from("organizations")
    .update({ widget_key: newSiteId() })
    .eq("id", result.organizationId)
    .is("widget_key", null);
  if (siteIdError) {
    console.warn("Site ID not created with the project:", siteIdError.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/organizations");

  return { success: true, data: { id: result.organizationId } };
}

export async function getOrganizationById(
  orgId: string
): Promise<OrganizationWithRole | null> {
  const access = await getOrgAccess(orgId);
  if (!access) return null;

  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("id, name, slug, analytics_enabled, created_at, updated_at")
    .eq("id", orgId)
    .maybeSingle();
  if (error || !data) return null;

  return { ...data, role: access.role };
}

export async function updateOrganizationAction(
  orgId: string,
  formData: FormData
): Promise<ActionResult> {
  const { updateOrganizationSchema } = await import(
    "@/lib/validations/organization"
  );
  const parsed = updateOrganizationSchema.safeParse({
    name: formData.get("name"),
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

  if (!(await getOrgAccess(orgId))) {
    return { success: false, error: "You do not have permission to edit this organization" };
  }

  const baseSlug = slugify(parsed.data.name);
  let slug = baseSlug;
  let suffix = 1;

  while (true) {
    const { data: existing } = await supabase
      .from("organizations")
      .select("id")
      .eq("slug", slug)
      .neq("id", orgId)
      .maybeSingle();

    if (!existing) break;
    slug = `${baseSlug}-${suffix}`;
    suffix++;
  }

  const { error } = await supabase
    .from("organizations")
    .update({ name: parsed.data.name, slug })
    .eq("id", orgId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}`);
  revalidatePath("/organizations");

  return { success: true, data: undefined };
}

export async function setOrganizationAnalyticsAction(
  orgId: string,
  enabled: boolean
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const access = await getOrgAccess(orgId);
  if (access?.role !== "owner") {
    return { success: false, error: "Only SnapBot admins can change the analytics switch" };
  }

  const { error } = await supabase
    .from("organizations")
    .update({ analytics_enabled: enabled === true })
    .eq("id", orgId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/organizations/${orgId}`, "layout");

  return { success: true, data: undefined };
}

export async function deleteOrganizationAction(
  orgId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "You must be logged in" };
  }

  const access = await getOrgAccess(orgId);
  if (access?.role !== "owner") {
    return { success: false, error: "Only SnapBot admins can delete an organization" };
  }

  const admin = createAdminClient();

  // One statement: every table under organizations is on delete cascade (or
  // set null), so either the whole org goes or nothing does.
  const { data: deleted, error } = await admin
    .from("organizations")
    .delete()
    .eq("id", orgId)
    .select("id");

  if (error) {
    return { success: false, error: "Failed to delete the organization. Nothing was removed." };
  }

  if (!deleted?.length) {
    return { success: false, error: "Organization not found" };
  }

  revalidatePath("/organizations");
  revalidatePath("/dashboard");

  return { success: true, data: undefined };
}
