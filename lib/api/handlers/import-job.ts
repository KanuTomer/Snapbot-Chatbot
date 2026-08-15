import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

export async function handleImportJob(orgId: string, jobId: string) {
  const supabase = createAdminClient();

  const { data: job, error: jobError } = await supabase
    .from("import_jobs")
    .select(
      "id, organization_id, source_url, status, page_count, error_message, created_at, updated_at, completed_at"
    )
    .eq("id", jobId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (jobError) {
    return NextResponse.json({ error: jobError.message }, { status: 500 });
  }

  if (!job) {
    return NextResponse.json({ error: "Import job not found" }, { status: 404 });
  }

  const { data: pages, error: pagesError } = await supabase
    .from("imported_pages")
    .select("id, title, url, created_at")
    .eq("import_job_id", jobId)
    .order("created_at", { ascending: true });

  if (pagesError) {
    return NextResponse.json({ error: pagesError.message }, { status: 500 });
  }

  return NextResponse.json({
    job: {
      id: job.id,
      organizationId: job.organization_id,
      sourceUrl: job.source_url,
      status: job.status,
      pageCount: job.page_count,
      errorMessage: job.error_message,
      createdAt: job.created_at,
      updatedAt: job.updated_at,
      completedAt: job.completed_at,
    },
    pages: (pages ?? []).map((page) => ({
      id: page.id,
      title: page.title,
      url: page.url,
      createdAt: page.created_at,
    })),
  });
}
