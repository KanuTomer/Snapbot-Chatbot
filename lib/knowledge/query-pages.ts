import type { SupabaseClient } from "@supabase/supabase-js";

import { escapeIlikePattern } from "@/lib/validations/knowledge";
import type { Database } from "@/types/database";
import type { ImportJob, KnowledgePage } from "@/types";

type JobWithOrg = ImportJob & {
  organizations: { name: string } | null;
};

function mapToKnowledgePages(
  pages: Array<{
    id: string;
    import_job_id: string;
    title: string | null;
    url: string;
    markdown_content: string | null;
    created_at: string;
  }>,
  jobsById: Map<string, JobWithOrg>
): KnowledgePage[] {
  return pages
    .map((page) => {
      const job = jobsById.get(page.import_job_id);
      if (!job) return null;

      return {
        ...page,
        source_url: job.source_url,
        organization_id: job.organization_id,
        organization_name: job.organizations?.name ?? "Unknown",
      };
    })
    .filter((page): page is KnowledgePage => page !== null);
}

export async function queryKnowledgePages(
  supabase: SupabaseClient<Database>,
  orgId: string,
  query?: string
): Promise<KnowledgePage[]> {
  const { data: jobs, error: jobsError } = await supabase
    .from("import_jobs")
    .select(
      `
      *,
      organizations ( name )
    `
    )
    .eq("organization_id", orgId);

  if (jobsError || !jobs) return [];

  const typedJobs = jobs as unknown as JobWithOrg[];
  const jobIds = typedJobs.map((job) => job.id);
  if (jobIds.length === 0) return [];

  const jobsById = new Map(typedJobs.map((job) => [job.id, job]));

  let pagesQuery = supabase
    .from("imported_pages")
    .select("*")
    .in("import_job_id", jobIds)
    .order("created_at", { ascending: false });

  const trimmedQuery = query?.trim();
  if (trimmedQuery) {
    const pattern = `%${escapeIlikePattern(trimmedQuery)}%`;
    pagesQuery = pagesQuery.or(
      `title.ilike.${pattern},url.ilike.${pattern},markdown_content.ilike.${pattern}`
    );
  }

  const { data: pages, error } = await pagesQuery;
  if (error || !pages) return [];

  return mapToKnowledgePages(pages, jobsById);
}
