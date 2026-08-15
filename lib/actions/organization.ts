"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils/slug";
import { createOrganizationSchema } from "@/lib/validations/organization";
import type {
  ActionResult,
  Organization,
  OrganizationRole,
  OrganizationWithRole,
} from "@/types";

type MemberWithOrganization = {
  role: OrganizationRole;
  organizations: Organization | null;
};

export async function getUserOrganizations(): Promise<OrganizationWithRole[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("organization_members")
    .select(
      `
      role,
      organizations (
        id,
        name,
        slug,
        created_at,
        updated_at
      )
    `
    )
    .eq("user_id", user.id);

  if (error || !data) return [];

  const rows = data as unknown as MemberWithOrganization[];

  return rows
    .filter((row) => row.organizations !== null)
    .map((row) => ({
      ...row.organizations!,
      role: row.role,
    }));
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
  const { createAdminClient } = await import("@/lib/supabase/admin");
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
          limit?: number;
        })
      : null;

  if (orgError || !result?.created || !result.organizationId) {
    const limit = typeof result?.limit === "number" ? result.limit : null;
    const messages: Record<string, string> = {
      maintenance: "The platform is temporarily under maintenance. Please try again later.",
      account_unavailable: "Your account is unavailable. Contact support.",
      subscription_inactive: "No active subscription. Please upgrade your plan.",
      chatbot_limit: limit
        ? `Chatbot limit reached (${limit}). Upgrade to add more.`
        : "Chatbot limit reached. Upgrade to add more.",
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

  revalidatePath("/dashboard");
  revalidatePath("/organizations");

  return { success: true, data: { id: result.organizationId } };
}

export async function getOrganizationById(
  orgId: string
): Promise<OrganizationWithRole | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("organization_members")
    .select(
      `
      role,
      organizations (
        id,
        name,
        slug,
        created_at,
        updated_at
      )
    `
    )
    .eq("user_id", user.id)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const row = data as unknown as MemberWithOrganization;
  if (!row.organizations) return null;

  return { ...row.organizations, role: row.role };
}

async function requireOrgAdmin(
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

  if (!data || !["owner", "admin"].includes(data.role)) {
    return null;
  }

  return { role: data.role };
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

  const access = await requireOrgAdmin(orgId, user.id);
  if (!access) {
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

  const { data: membership } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membership?.role !== "owner") {
    return { success: false, error: "Only the organization owner can delete it" };
  }

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();

  const { data: faqSets } = await admin
    .from("faq_sets")
    .select("id")
    .eq("organization_id", orgId);

  const faqSetIds = (faqSets ?? []).map((s) => s.id);
  if (faqSetIds.length > 0) {
    await admin.from("faqs").delete().in("faq_set_id", faqSetIds);
  }

  await admin.from("faq_sets").delete().eq("organization_id", orgId);
  await admin.from("document_chunks").delete().eq("organization_id", orgId);

  const { data: jobs } = await admin
    .from("import_jobs")
    .select("id")
    .eq("organization_id", orgId);

  const jobIds = (jobs ?? []).map((j) => j.id);
  if (jobIds.length > 0) {
    await admin.from("imported_pages").delete().in("import_job_id", jobIds);
  }

  await admin.from("import_jobs").delete().eq("organization_id", orgId);
  await admin.from("widget_settings").delete().eq("organization_id", orgId);
  await admin.from("organization_members").delete().eq("organization_id", orgId);
  await admin.from("organizations").delete().eq("id", orgId);

  revalidatePath("/organizations");
  revalidatePath("/dashboard");

  return { success: true, data: undefined };
}
