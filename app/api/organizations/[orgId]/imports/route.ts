import { after, NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import {
  assertUsageAllowed,
  getBillingUserForOrg,
  isUsageLimitError,
  usageLimitResponse,
} from "@/lib/billing/enforcement";
import { processImportJob } from "@/lib/imports/process-import";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { websiteImportSchema } from "@/lib/validations/website-import";

type RouteContext = {
  params: Promise<{ orgId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = websiteImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const billingUserId = await getBillingUserForOrg(orgId);

  try {
    await assertUsageAllowed(billingUserId, "create_website", { orgId });
    await assertUsageAllowed(billingUserId, "crawl", { orgId });
  } catch (error) {
    if (isUsageLimitError(error)) return usageLimitResponse(error);
    throw error;
  }

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("import_jobs")
    .insert({
      organization_id: orgId,
      user_id: user.id,
      source_url: parsed.data.url,
      status: "pending",
    })
    .select("*")
    .single();

  if (error || !job) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create import job" },
      { status: 500 }
    );
  }

  after(async () => {
    await processImportJob(job.id);
  });

  return NextResponse.json({ job }, { status: 201 });
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: jobs, error } = await supabase
    .from("import_jobs")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ jobs: jobs ?? [] });
}

export async function DELETE(request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const jobIds = Array.isArray((body as { jobIds?: unknown })?.jobIds)
    ? ((body as { jobIds: unknown[] }).jobIds.filter(
        (id): id is string => typeof id === "string" && id.length > 0
      ))
    : [];

  if (jobIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one import to delete" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: ownedJobs, error: ownedError } = await admin
    .from("import_jobs")
    .select("id")
    .eq("organization_id", orgId)
    .in("id", jobIds);

  if (ownedError) {
    return NextResponse.json({ error: ownedError.message }, { status: 500 });
  }

  const ownedIds = (ownedJobs ?? []).map((job) => job.id);
  if (ownedIds.length !== jobIds.length) {
    return NextResponse.json(
      { error: "One or more import jobs were not found in this organization" },
      { status: 404 }
    );
  }

  const { error: deleteError } = await admin
    .from("import_jobs")
    .delete()
    .eq("organization_id", orgId)
    .in("id", ownedIds);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: ownedIds.length, jobIds: ownedIds });
}
