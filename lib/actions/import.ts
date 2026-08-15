"use server";

import { createClient } from "@/lib/supabase/server";
import type { ImportJob, ImportJobWithPages, ImportedPage } from "@/types";

export async function getImportJobs(orgId: string): Promise<ImportJob[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("import_jobs")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return data as ImportJob[];
}

export async function getImportJobById(
  orgId: string,
  jobId: string
): Promise<ImportJobWithPages | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: job, error: jobError } = await supabase
    .from("import_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (jobError || !job) return null;

  const { data: pages, error: pagesError } = await supabase
    .from("imported_pages")
    .select("*")
    .eq("import_job_id", jobId)
    .order("created_at", { ascending: true });

  if (pagesError) return null;

  return {
    ...(job as ImportJob),
    pages: (pages ?? []) as ImportedPage[],
  };
}
