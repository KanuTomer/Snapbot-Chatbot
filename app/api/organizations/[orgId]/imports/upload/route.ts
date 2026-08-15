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
import {
  MAX_KB_UPLOAD_SIZE,
  detectImportFileType,
  normalizeSourceKey,
} from "@/lib/validations/file-import";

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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "File is empty" }, { status: 400 });
  }

  if (file.size > MAX_KB_UPLOAD_SIZE) {
    return NextResponse.json(
      { error: "File must be 20MB or smaller" },
      { status: 400 }
    );
  }

  const fileType = detectImportFileType(file.name, file.type);
  if (!fileType) {
    return NextResponse.json(
      { error: "Only PDF, DOCX, and TXT files are supported" },
      { status: 400 }
    );
  }

  const sourceKey = normalizeSourceKey(file.name);
  if (!sourceKey) {
    return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: existingJob } = await admin
    .from("import_jobs")
    .select("id")
    .eq("organization_id", orgId)
    .eq("source_type", "file")
    .eq("source_key", sourceKey)
    .eq("status", "completed")
    .maybeSingle();

  const isReplace = Boolean(existingJob);
  const billingUserId = await getBillingUserForOrg(orgId);

  try {
    await assertUsageAllowed(billingUserId, isReplace ? "resync" : "crawl", {
      orgId,
    });
  } catch (error) {
    if (isUsageLimitError(error)) return usageLimitResponse(error);
    throw error;
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const storagePath = `${orgId}/${Date.now()}-${sourceKey}`;

  const { error: uploadError } = await admin.storage
    .from("kb-uploads")
    .upload(storagePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data: job, error: insertError } = await admin
    .from("import_jobs")
    .insert({
      organization_id: orgId,
      user_id: user.id,
      source_url: file.name,
      status: "pending",
      source_type: "file",
      file_path: storagePath,
      file_type: fileType,
      source_key: sourceKey,
    })
    .select("*")
    .single();

  if (insertError || !job) {
    await admin.storage.from("kb-uploads").remove([storagePath]);
    return NextResponse.json(
      { error: insertError?.message ?? "Failed to create import job" },
      { status: 500 }
    );
  }

  after(async () => {
    await processImportJob(job.id);
  });

  return NextResponse.json({ job, isReplace }, { status: 201 });
}
