import { after, NextResponse } from "next/server";

import { getAuthenticatedUser, verifyOrgMembership } from "@/lib/api/auth";
import {
  assertUsageAllowed,
  getBillingUserForOrg,
  isUsageLimitError,
  usageLimitResponse,
} from "@/lib/billing/enforcement";
import { processFaqGeneration } from "@/lib/faqs/generate-faqs";
import { createClient } from "@/lib/supabase/server";
import { generateFaqsSchema } from "@/lib/validations/faq";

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
    body = {};
  }

  const parsed = generateFaqsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  let importJob: { id: string; source_url: string } | null = null;

  if (parsed.data.importJobId) {
    const { data: job } = await supabase
      .from("import_jobs")
      .select("id, source_url")
      .eq("id", parsed.data.importJobId)
      .eq("organization_id", orgId)
      .maybeSingle();

    if (!job) {
      return NextResponse.json(
        { error: "Import job not found" },
        { status: 404 }
      );
    }

    importJob = job;
  }

  const title =
    parsed.data.title ??
    (importJob
      ? `FAQs from ${importJob.source_url}`
      : "FAQs from knowledge base");

  const billingUserId = await getBillingUserForOrg(orgId);

  try {
    await assertUsageAllowed(billingUserId, "generate_faq", { orgId });
  } catch (error) {
    if (isUsageLimitError(error)) return usageLimitResponse(error);
    throw error;
  }

  const { data: faqSet, error } = await supabase
    .from("faq_sets")
    .insert({
      organization_id: orgId,
      user_id: user.id,
      import_job_id: parsed.data.importJobId ?? null,
      title,
      status: "draft",
      generation_status: "pending",
    })
    .select("*")
    .single();

  if (error || !faqSet) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create FAQ set" },
      { status: 500 }
    );
  }

  after(async () => {
    await processFaqGeneration(faqSet.id);
  });

  return NextResponse.json({ faqSet }, { status: 201 });
}
