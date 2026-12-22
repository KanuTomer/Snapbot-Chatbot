import type { SupabaseClient } from "@supabase/supabase-js";

import { embedTexts } from "@/lib/gemini/embeddings";
import { toPgVector } from "@/lib/rag/vector";
import { resolveApiKey } from "@/lib/providers/resolver";
import { chunkMarkdown, estimateTokenCount } from "@/lib/rag/chunker";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type IndexClient = SupabaseClient<Database>;

type PageToIndex = {
  id: string;
  import_job_id: string;
  title: string | null;
  url: string;
  markdown_content: string | null;
  import_jobs: { organization_id: string };
};

type IndexImportJobOptions = {
  /** Use service-role client (required for background `after()` file imports). */
  useAdmin?: boolean;
  /** Index only these pages of the job (a resync's newly staged pages). */
  pageIds?: string[];
};

async function resolveIndexClient(useAdmin?: boolean): Promise<IndexClient> {
  if (useAdmin) return createAdminClient();
  return createClient();
}

export async function indexImportedPage(pageId: string): Promise<number> {
  const supabase = await createClient();

  const { data: page, error } = await supabase
    .from("imported_pages")
    .select(
      `
      id,
      import_job_id,
      title,
      url,
      markdown_content,
      import_jobs ( organization_id )
    `
    )
    .eq("id", pageId)
    .single();

  if (error || !page) {
    throw new Error("Imported page not found");
  }

  const pageData = page as unknown as PageToIndex;
  const geminiKey = await resolveApiKey("gemini");
  const chunkCount = await indexPageRecord(pageData, geminiKey, supabase);

  return chunkCount;
}

export async function indexImportJob(
  jobId: string,
  apiKey: string,
  options?: IndexImportJobOptions
): Promise<number> {
  const supabase = await resolveIndexClient(options?.useAdmin);

  let query = supabase
    .from("imported_pages")
    .select(
      `
      id,
      import_job_id,
      title,
      url,
      markdown_content,
      import_jobs ( organization_id )
    `
    )
    .eq("import_job_id", jobId);

  if (options?.pageIds) {
    if (options.pageIds.length === 0) return 0;
    query = query.in("id", options.pageIds);
  }

  const { data: pages, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  if (!pages?.length) return 0;

  let totalChunks = 0;
  for (const page of pages) {
    totalChunks += await indexPageRecord(
      page as unknown as PageToIndex,
      apiKey,
      supabase
    );
  }

  return totalChunks;
}

export async function indexOrganizationContent(
  orgId: string,
  importJobId?: string
): Promise<{ pagesIndexed: number; chunksIndexed: number }> {
  const supabase = await createClient();

  let query = supabase
    .from("imported_pages")
    .select(
      `
      id,
      import_job_id,
      title,
      url,
      markdown_content,
      import_jobs!inner ( organization_id )
    `
    )
    .eq("import_jobs.organization_id", orgId);

  if (importJobId) {
    query = query.eq("import_job_id", importJobId);
  }

  const { data: pages, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  if (!pages?.length) {
    return { pagesIndexed: 0, chunksIndexed: 0 };
  }

  const geminiKey = await resolveApiKey("gemini");

  let chunksIndexed = 0;
  for (const page of pages) {
    chunksIndexed += await indexPageRecord(
      page as unknown as PageToIndex,
      geminiKey,
      supabase
    );
  }

  return { pagesIndexed: pages.length, chunksIndexed };
}

async function indexPageRecord(
  page: PageToIndex,
  apiKey: string,
  supabase: IndexClient
): Promise<number> {
  const organizationId = page.import_jobs.organization_id;
  const chunks = page.markdown_content?.trim()
    ? chunkMarkdown(page.markdown_content)
    : [];

  const { error: deleteError } = await supabase
    .from("document_chunks")
    .delete()
    .eq("imported_page_id", page.id);
  if (deleteError) {
    throw new Error(deleteError.message);
  }

  // Deleting the previous chunks is itself the complete reindex operation for
  // an empty page. The database trigger advances knowledge_revision and clears
  // cached answers in the same transaction as that deletion.
  if (chunks.length === 0) return 0;

  const embeddings = await embedTexts(chunks, "document", apiKey, {
    orgId: organizationId,
    kind: "index_embedding",
  });

  const records = chunks.map((content, index) => ({
    organization_id: organizationId,
    imported_page_id: page.id,
    import_job_id: page.import_job_id,
    chunk_index: index,
    content,
    token_count: estimateTokenCount(content),
    page_title: page.title,
    page_url: page.url,
    embedding: toPgVector(embeddings[index]),
  }));

  const { error } = await supabase.from("document_chunks").insert(records);

  if (error) {
    throw new Error(error.message);
  }

  return records.length;
}
