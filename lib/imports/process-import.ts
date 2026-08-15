import type { SupabaseClient } from "@supabase/supabase-js";

import {
  crawlWebsite,
  extractPageTitle,
  extractPageUrl,
  type FirecrawlPage,
} from "@/lib/firecrawl/client";
import {
  recordUsageAndCredits,
} from "@/lib/billing/enforcement";
import {
  getBillingUserForOrg,
} from "@/lib/billing/usage";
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

function buildPageRecords(
  jobId: string,
  pages: FirecrawlPage[]
): PageRecord[] {
  return pages
    .map((page) => {
      const url = extractPageUrl(page.metadata);
      if (!url) return null;

      return {
        import_job_id: jobId,
        title: extractPageTitle(page.metadata?.title),
        url,
        markdown_content: page.markdown ?? null,
      };
    })
    .filter((record): record is PageRecord => record !== null);
}

async function saveImportedPages(
  jobId: string,
  pageRecords: PageRecord[],
  replaceExisting: boolean
): Promise<void> {
  const supabase = await createClient();

  if (replaceExisting) {
    const { error: deleteError } = await supabase
      .from("imported_pages")
      .delete()
      .eq("import_job_id", jobId);

    if (deleteError) {
      throw new Error(deleteError.message);
    }
  }

  if (pageRecords.length === 0) {
    return;
  }

  const { error: insertError } = await supabase
    .from("imported_pages")
    .insert(pageRecords);

  if (insertError) {
    throw new Error(insertError.message);
  }
}

async function completeImportJob(
  jobId: string,
  pageCount: number,
  status: "completed" | "failed",
  errorMessage?: string
): Promise<void> {
  const supabase = await createClient();

  await supabase
    .from("import_jobs")
    .update({
      status,
      page_count: pageCount,
      error_message: errorMessage ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId);
}

async function runImportJob(
  jobId: string,
  replaceExisting: boolean,
  usageAction: "crawl" | "resync"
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

  const billingUserId = await getBillingUserForOrg(job.organization_id);
  const firecrawlKey = await resolveApiKey(billingUserId, "firecrawl");
  const geminiKey = await resolveApiKey(billingUserId, "gemini");

  await supabase
    .from("import_jobs")
    .update({ status: "processing", error_message: null })
    .eq("id", jobId);

  try {
    const pages = await crawlWebsite(job.source_url, firecrawlKey);
    const pageRecords = buildPageRecords(jobId, pages);

    if (pageRecords.length === 0) {
      await completeImportJob(jobId, 0, replaceExisting ? "failed" : "completed",
        replaceExisting ? "No pages were returned from the website crawl" : undefined
      );
      return;
    }

    await saveImportedPages(jobId, pageRecords, replaceExisting);
    await completeImportJob(jobId, pageRecords.length, "completed");

    await recordUsageAndCredits(billingUserId, usageAction, {
      orgId: job.organization_id,
    });

    try {
      await indexImportJob(jobId, geminiKey);
      await recordUsageAndCredits(billingUserId, "index_pages", {
        orgId: job.organization_id,
        pageCount: pageRecords.length,
      });
    } catch (indexError) {
      if (isProviderError(indexError)) {
        await reportProviderErrorAwait({
          provider: indexError.provider,
          operation: indexError.operation,
          error: indexError,
          userId: billingUserId,
          orgId: job.organization_id,
        });
      }
      // Indexing failure should not fail the import job
    }
  } catch (error) {
    if (isProviderError(error)) {
      await reportProviderErrorAwait({
        provider: error.provider,
        operation: error.operation,
        error,
        userId: billingUserId,
        orgId: job.organization_id,
      });
    }
    const message =
      error instanceof Error ? error.message : "Unknown error during import";
    await completeImportJob(jobId, 0, "failed", message);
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

  await runImportJob(jobId, false, "crawl");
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

  await runImportJob(jobId, true, "resync");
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
 * Re-upload replace: after the new page + chunks for `sourceKey` are fully
 * written and indexed, delete any *other* completed file import jobs with
 * the same organization + source_key. Deleting import_jobs cascades to
 * imported_pages and document_chunks, so old content only disappears once
 * the new content is safely in place (index-then-delete, never the reverse).
 */
async function swapReplaceFileSource(
  admin: SupabaseClient<Database>,
  organizationId: string,
  sourceKey: string,
  keepJobId: string
): Promise<void> {
  const { data: staleJobs } = await admin
    .from("import_jobs")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("source_type", "file")
    .eq("source_key", sourceKey)
    .neq("id", keepJobId);

  if (!staleJobs?.length) return;

  await admin
    .from("import_jobs")
    .delete()
    .in("id", staleJobs.map((staleJob) => staleJob.id));
}

export async function runFileImportJob(jobId: string): Promise<void> {
  const admin = createAdminClient();

  const { data: job, error: fetchError } = await admin
    .from("import_jobs")
    .select("id, organization_id, source_type, source_url, file_path, file_type, source_key")
    .eq("id", jobId)
    .single();

  if (fetchError || !job) {
    throw new Error("Import job not found");
  }

  const fileJob = job as FileImportJobRow;

  if (fileJob.source_type !== "file" || !fileJob.file_path || !fileJob.file_type) {
    throw new Error("Import job is not a file import");
  }

  const billingUserId = await getBillingUserForOrg(fileJob.organization_id);
  const geminiKey = await resolveApiKey(billingUserId, "gemini");

  await admin
    .from("import_jobs")
    .update({ status: "processing", error_message: null })
    .eq("id", jobId);

  try {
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

    await admin
      .from("import_jobs")
      .update({
        status: "completed",
        page_count: 1,
        error_message: null,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId);

    await recordUsageAndCredits(billingUserId, "crawl", {
      orgId: fileJob.organization_id,
    });

    try {
      const chunkCount = await indexImportJob(jobId, geminiKey, {
        useAdmin: true,
      });
      if (chunkCount === 0) {
        await admin
          .from("import_jobs")
          .update({
            error_message: "Indexing produced no searchable chunks",
          })
          .eq("id", jobId);
      } else {
        await recordUsageAndCredits(billingUserId, "index_pages", {
          orgId: fileJob.organization_id,
          pageCount: 1,
        });
      }
    } catch (indexError) {
      if (isProviderError(indexError)) {
        await reportProviderErrorAwait({
          provider: indexError.provider,
          operation: indexError.operation,
          error: indexError,
          userId: billingUserId,
          orgId: fileJob.organization_id,
        });
      }
      const indexMessage =
        indexError instanceof Error
          ? indexError.message
          : "Indexing failed after import";
      await admin
        .from("import_jobs")
        .update({ error_message: indexMessage })
        .eq("id", jobId);
      // Content remains saved; surface indexing failure on the job.
    }

    if (fileJob.source_key) {
      await swapReplaceFileSource(
        admin,
        fileJob.organization_id,
        fileJob.source_key,
        jobId
      );
    }
  } catch (error) {
    if (isProviderError(error)) {
      await reportProviderErrorAwait({
        provider: error.provider,
        operation: error.operation,
        error,
        userId: billingUserId,
        orgId: fileJob.organization_id,
      });
    }
    const message =
      error instanceof Error ? error.message : "Unknown error during file import";
    await markFileImportJobFailed(admin, jobId, message);
  }
}
