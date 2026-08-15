"use server";

import { createClient } from "@/lib/supabase/server";
import { queryKnowledgePages } from "@/lib/knowledge/query-pages";
import { escapeIlikePattern } from "@/lib/validations/knowledge";
import type { ImportJob, KnowledgePage, KnowledgeStats } from "@/types";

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

async function getJobsForOrganizations(
  orgIds: string[]
): Promise<JobWithOrg[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("import_jobs")
    .select(
      `
      *,
      organizations ( name )
    `
    )
    .in("organization_id", orgIds);

  if (error || !data) return [];

  return data as unknown as JobWithOrg[];
}

export async function getKnowledgePages(
  orgId: string,
  query?: string
): Promise<KnowledgePage[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  return queryKnowledgePages(supabase, orgId, query);
}

export async function getKnowledgePageById(
  orgId: string,
  pageId: string
): Promise<KnowledgePage | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: page, error } = await supabase
    .from("imported_pages")
    .select("*")
    .eq("id", pageId)
    .maybeSingle();

  if (error || !page) return null;

  const { data: job, error: jobError } = await supabase
    .from("import_jobs")
    .select(
      `
      *,
      organizations ( name )
    `
    )
    .eq("id", page.import_job_id)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (jobError || !job) return null;

  const jobWithOrg = job as unknown as JobWithOrg;

  return {
    ...page,
    source_url: jobWithOrg.source_url,
    organization_id: jobWithOrg.organization_id,
    organization_name: jobWithOrg.organizations?.name ?? "Unknown",
  };
}

export async function searchKnowledgeGlobal(
  query: string,
  limit = 50
): Promise<KnowledgePage[]> {
  const trimmedQuery = query?.trim();
  if (!trimmedQuery) {
    return getRecentKnowledgePages(limit);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id);

  if (!memberships?.length) return [];

  const orgIds = memberships.map((m) => m.organization_id);
  const jobs = await getJobsForOrganizations(orgIds);
  const jobIds = jobs.map((job) => job.id);
  if (jobIds.length === 0) return [];

  const jobsById = new Map(jobs.map((job) => [job.id, job]));
  const pattern = `%${escapeIlikePattern(trimmedQuery)}%`;

  const { data: pages, error } = await supabase
    .from("imported_pages")
    .select("*")
    .in("import_job_id", jobIds)
    .or(`title.ilike.${pattern},url.ilike.${pattern},markdown_content.ilike.${pattern}`)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !pages) return [];

  return mapToKnowledgePages(pages, jobsById);
}

export async function getRecentKnowledgePages(
  limit = 8
): Promise<KnowledgePage[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data: memberships, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id);

  if (membershipError || !memberships?.length) return [];

  const orgIds = memberships.map((membership) => membership.organization_id);
  const jobs = await getJobsForOrganizations(orgIds);
  const jobIds = jobs.map((job) => job.id);
  if (jobIds.length === 0) return [];

  const jobsById = new Map(jobs.map((job) => [job.id, job]));

  const { data: pages, error } = await supabase
    .from("imported_pages")
    .select("*")
    .in("import_job_id", jobIds)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !pages) return [];

  return mapToKnowledgePages(pages, jobsById);
}

export async function getKnowledgeStats(): Promise<KnowledgeStats> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { totalPages: 0, totalSources: 0, organizationCount: 0 };
  }

  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id);

  const orgIds = memberships?.map((membership) => membership.organization_id) ?? [];
  if (orgIds.length === 0) {
    return { totalPages: 0, totalSources: 0, organizationCount: 0 };
  }

  const jobs = await getJobsForOrganizations(orgIds);
  const jobIds = jobs.map((job) => job.id);

  if (jobIds.length === 0) {
    return {
      totalPages: 0,
      totalSources: 0,
      organizationCount: orgIds.length,
    };
  }

  const { count } = await supabase
    .from("imported_pages")
    .select("*", { count: "exact", head: true })
    .in("import_job_id", jobIds);

  const uniqueSources = new Set(jobs.map((job) => job.source_url));

  return {
    totalPages: count ?? 0,
    totalSources: uniqueSources.size,
    organizationCount: orgIds.length,
  };
}

export async function getImportSources(orgId: string): Promise<ImportJob[]> {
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
