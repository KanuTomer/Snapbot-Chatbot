import type { SupabaseClient } from "@supabase/supabase-js";

import {
  crawlWebsite,
  extractPageTitle,
  extractPageUrl,
  type FirecrawlPage,
} from "@/lib/firecrawl/client";
import { parseUploadedFile } from "@/lib/imports/parse-file";
import { resolveApiKey } from "@/lib/providers/resolver";
import { isProviderError } from "@/lib/providers/provider-error";
import { reportProviderErrorAwait } from "@/lib/providers/report-provider-error";
import { indexImportJob } from "@/lib/rag/index-content";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import type { ImportFileType } from "@/types";

type PageRecord = {
  import_job_id: string;
  title: string | null;
  url: string;
  markdown_content: string | null;
};

/**
 * One record per distinct page. A crawl can return the same page more than
 * once (the same URL, or the same text under another address); keeping the
 * copies only repeats chunks and sources in answers.
 */
function buildPageRecords(
  jobId: string,
  pages: FirecrawlPage[]
): PageRecord[] {
  const seenUrls = new Set<string>();
  const seenContent = new Set<string>();
  const records: PageRecord[] = [];

  for (const page of pages) {
    const url = extractPageUrl(page.metadata);
    if (!url || seenUrls.has(url)) continue;

    const content = page.markdown?.trim() ?? "";
    if (content && seenContent.has(content)) continue;

    seenUrls.add(url);
    if (content) seenContent.add(content);
    records.push({
      import_job_id: jobId,
      title: extractPageTitle(page.metadata?.title),
      url,
      markdown_content: page.markdown ?? null,
    });
  }

  return records;
}

async function listImportedPageIds(jobId: string): Promise<string[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("imported_pages")
    .select("id")
    .eq("import_job_id", jobId);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((page) => page.id);
}

async function insertImportedPages(pageRecords: PageRecord[]): Promise<string[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("imported_pages")
    .insert(pageRecords)
    .select("id");

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((page) => page.id);
}

/** Deleting pages cascades to their chunks (and invalidates cached answers). */
async function deleteImportedPages(pageIds: string[]): Promise<void> {
  if (pageIds.length === 0) return;

  const supabase = await createClient();

  const { error } = await supabase
    .from("imported_pages")
    .delete()
    .in("id", pageIds);

  if (error) {
    throw new Error(error.message);
  }
}

async function completeImportJob(
  jobId: string,
  pageCount: number,
  status: "completed" | "failed",
  errorMessage?: string
): Promise<void> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("import_jobs")
    .update({
      status,
      page_count: pageCount,
      error_message: errorMessage ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId);

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Crawl, save and index a website import. A resync stages the new pages next
 * to the existing ones and deletes the old pages only after the new ones are
 * indexed, so a failed resync leaves the previous knowledge searchable. The
 * job is marked completed only once its content is searchable.
 */
async function runImportJob(
  jobId: string,
  replaceExisting: boolean
): Promise<void> {
  const supabase = await createClient();

  const { data: job, error: fetchError } = await supabase
    .from("import_jobs")
    .select("id, source_url, status, organization_id")
    .eq("id", jobId)
    .single();

  if (fetchError || !job) {
    throw new Error("Import job not found");
  }

  await supabase
    .from("import_jobs")
    .update({ status: "processing", error_message: null })
    .eq("id", jobId);

  // New pages of a resync that haven't replaced the old ones yet.
  let stagedPageIds: string[] = [];
  let previousPageIds: string[] = [];

  try {
    const firecrawlKey = await resolveApiKey("firecrawl");
    const geminiKey = await resolveApiKey("gemini");

    const pages = await crawlWebsite(job.source_url, firecrawlKey);
    const pageRecords = buildPageRecords(jobId, pages);

    if (pageRecords.length === 0) {
      await completeImportJob(jobId, 0, replaceExisting ? "failed" : "completed",
        replaceExisting ? "No pages were returned from the website crawl" : undefined
      );
      return;
    }

    if (replaceExisting) previousPageIds = await listImportedPageIds(jobId);
    const newPageIds = await insertImportedPages(pageRecords);
    if (replaceExisting) stagedPageIds = newPageIds;

    let indexFailure: string | null = null;
    try {
      const chunkCount = await indexImportJob(jobId, geminiKey, {
        pageIds: newPageIds,
      });
      if (chunkCount === 0) {
        indexFailure = "Indexing produced no searchable chunks";
      }
    } catch (indexError) {
      if (isProviderError(indexError)) {
        await reportProviderErrorAwait({
          provider: indexError.provider,
          operation: indexError.operation,
          error: indexError,
          orgId: job.organization_id,
        });
      }
      indexFailure =
        indexError instanceof Error ? indexError.message : "Indexing failed";
    }

    if (indexFailure) {
      if (replaceExisting) {
        await deleteImportedPages(stagedPageIds);
        stagedPageIds = [];
        await completeImportJob(jobId, previousPageIds.length, "failed",
          `${indexFailure}. The previous content is still active.`
        );
      } else {
        await completeImportJob(jobId, newPageIds.length, "failed",
          `${indexFailure}. The pages were saved; re-sync to try indexing again.`
        );
      }
      return;
    }

    await deleteImportedPages(previousPageIds);
    stagedPageIds = [];
    await completeImportJob(jobId, newPageIds.length, "completed");
  } catch (error) {
    if (isProviderError(error)) {
      await reportProviderErrorAwait({
        provider: error.provider,
        operation: error.operation,
        error,
        orgId: job.organization_id,
      });
    }
    if (stagedPageIds.length > 0) {
      await deleteImportedPages(stagedPageIds).catch(() => undefined);
    }
    const message =
      error instanceof Error ? error.message : "Unknown error during import";
    // Without staged pages left, a resync's previous pages are still active.
    await completeImportJob(jobId, previousPageIds.length, "failed", message);
  }
}

export async function processImportJob(jobId: string): Promise<void> {
  const supabase = await createClient();

  const { data: job } = await supabase
    .from("import_jobs")
    .select("id, status, source_type")
    .eq("id", jobId)
    .single();

  if (!job || job.status !== "pending") {
    return;
  }

  if (job.source_type === "file") {
    await runFileImportJob(jobId);
    return;
  }

  await runImportJob(jobId, false);
}

export async function resyncImportJob(jobId: string): Promise<void> {
  const supabase = await createClient();

  const { data: job } = await supabase
    .from("import_jobs")
    .select("id, status, source_type")
    .eq("id", jobId)
    .single();

  if (!job) {
    throw new Error("Import job not found");
  }

  if (job.source_type === "file") {
    throw new Error(
      "File imports don't support re-sync. Upload a new file with the same name to replace this document."
    );
  }

  if (job.status === "pending" || job.status === "processing") {
    throw new Error("Import job is already in progress");
  }

  await runImportJob(jobId, true);
}

// ============================================================================
// File-based KB ingestion (LeadMaster Phase 3)
// ============================================================================

type FileImportJobRow = {
  id: string;
  organization_id: string;
  source_type: string;
  source_url: string;
  file_path: string | null;
  file_type: ImportFileType | null;
  source_key: string | null;
  created_at: string;
};

async function downloadUploadedFile(
  admin: SupabaseClient<Database>,
  filePath: string
): Promise<Buffer> {
  const { data, error } = await admin.storage.from("kb-uploads").download(filePath);

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to download uploaded file");
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function markFileImportJobFailed(
  admin: SupabaseClient<Database>,
  jobId: string,
  errorMessage: string
): Promise<void> {
  await admin
    .from("import_jobs")
    .update({
      status: "failed",
      page_count: 0,
      error_message: errorMessage,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId);
}

/**
 * Re-upload replace: once the new job's content is indexed, delete the
 * *older* file import jobs with the same organization + source_key. Deleting
 * import_jobs cascades to imported_pages and document_chunks, so old content
 * only disappears once the new content is searchable. Only older jobs are
 * deleted, so the newest upload wins and a newer replacement still in
 * progress is never removed.
 */
async function swapReplaceFileSource(
  admin: SupabaseClient<Database>,
  organizationId: string,
  sourceKey: string,
  keepJob: { id: string; created_at: string }
): Promise<void> {
  const { error } = await admin
    .from("import_jobs")
    .delete()
    .eq("organization_id", organizationId)
    .eq("source_type", "file")
    .eq("source_key", sourceKey)
    .neq("id", keepJob.id)
    .lt("created_at", keepJob.created_at);

  if (error) {
    // The new version is live either way; the old one stays until the next upload.
    console.error("Failed to remove replaced file imports", keepJob.id, error.message);
  }
}

export async function runFileImportJob(jobId: string): Promise<void> {
  const admin = createAdminClient();

  const { data: job, error: fetchError } = await admin
    .from("import_jobs")
    .select("id, organization_id, source_type, source_url, file_path, file_type, source_key, created_at")
    .eq("id", jobId)
    .single();

  if (fetchError || !job) {
    throw new Error("Import job not found");
  }

  const fileJob = job as FileImportJobRow;

  if (fileJob.source_type !== "file" || !fileJob.file_path || !fileJob.file_type) {
    throw new Error("Import job is not a file import");
  }

  await admin
    .from("import_jobs")
    .update({ status: "processing", error_message: null })
    .eq("id", jobId);

  try {
    const geminiKey = await resolveApiKey("gemini");

    const buffer = await downloadUploadedFile(admin, fileJob.file_path);
    const { content } = await parseUploadedFile(buffer, fileJob.file_type);

    if (!content.trim()) {
      await markFileImportJobFailed(
        admin,
        jobId,
        "No readable text found in the uploaded file"
      );
      return;
    }

    const { data: page, error: pageError } = await admin
      .from("imported_pages")
      .insert({
        import_job_id: jobId,
        title: fileJob.source_url,
        url: `kb-uploads/${fileJob.file_path}`,
        markdown_content: content,
        source_key: fileJob.source_key,
      })
      .select("id")
      .single();

    if (pageError || !page) {
      throw new Error(pageError?.message ?? "Failed to save imported file content");
    }

    // A failed or empty index keeps any earlier version of this file active:
    // the job fails and the replace swap below never runs.
    let indexFailure: string | null = null;
    try {
      const chunkCount = await indexImportJob(jobId, geminiKey, {
        useAdmin: true,
      });
      if (chunkCount === 0) {
        indexFailure = "Indexing produced no searchable chunks";
      }
    } catch (indexError) {
      if (isProviderError(indexError)) {
        await reportProviderErrorAwait({
          provider: indexError.provider,
          operation: indexError.operation,
          error: indexError,
          orgId: fileJob.organization_id,
        });
      }
      indexFailure =
        indexError instanceof Error
          ? indexError.message
          : "Indexing failed after import";
    }

    if (indexFailure) {
      await markFileImportJobFailed(
        admin,
        jobId,
        `${indexFailure}. Any earlier version of this file is still active.`
      );
      return;
    }

    const { error: completeError } = await admin
      .from("import_jobs")
      .update({
        status: "completed",
        page_count: 1,
        error_message: null,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);

    if (completeError) {
      throw new Error(completeError.message);
    }

    if (fileJob.source_key) {
      await swapReplaceFileSource(
        admin,
        fileJob.organization_id,
        fileJob.source_key,
        fileJob
      );
    }

  } catch (error) {
    if (isProviderError(error)) {
      await reportProviderErrorAwait({
        provider: error.provider,
        operation: error.operation,
        error,
        orgId: fileJob.organization_id,
      });
    }
    const message =
      error instanceof Error ? error.message : "Unknown error during file import";
    await markFileImportJobFailed(admin, jobId, message);
  }
}
