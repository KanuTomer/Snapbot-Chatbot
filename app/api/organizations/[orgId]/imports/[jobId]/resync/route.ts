import { after, NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import {
  assertUsageAllowed,
  getBillingUserForOrg,
  isUsageLimitError,
  usageLimitResponse,
} from "@/lib/billing/enforcement";
import { resyncImportJob } from "@/lib/imports/process-import";
import { createClient } from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{ orgId: string; jobId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, jobId } = await context.params;
  const membership = await verifyOrgMembership(orgId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("import_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!job) {
    return NextResponse.json({ error: "Import job not found" }, { status: 404 });
  }

  if (job.source_type === "file") {
    return NextResponse.json(
      {
        error:
          "File imports don't support re-sync. Upload a new file with the same name to replace this document.",
      },
      { status: 400 }
    );
  }

  if (job.status === "pending" || job.status === "processing") {
    return NextResponse.json(
      { error: "Import job is already in progress" },
      { status: 409 }
    );
  }

  const billingUserId = await getBillingUserForOrg(orgId);

  try {
    await assertUsageAllowed(billingUserId, "resync", { orgId });
  } catch (error) {
    if (isUsageLimitError(error)) return usageLimitResponse(error);
    throw error;
  }

  after(async () => {
    await resyncImportJob(jobId);
  });

  return NextResponse.json({
    job: {
      ...job,
      status: "pending" as const,
      page_count: 0,
      error_message: null,
      completed_at: null,
    },
  });
}
