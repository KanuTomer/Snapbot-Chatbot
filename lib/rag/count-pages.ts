import { createClient } from "@/lib/supabase/server";

export async function countPagesToIndex(
  orgId: string,
  options: { importedPageId?: string; importJobId?: string }
): Promise<number> {
  const supabase = await createClient();

  if (options.importedPageId) {
    const { data } = await supabase
      .from("imported_pages")
      .select("id, markdown_content, import_jobs!inner(organization_id)")
      .eq("id", options.importedPageId)
      .eq("import_jobs.organization_id", orgId)
      .maybeSingle();

    if (!data?.markdown_content?.trim()) return 0;
    return 1;
  }

  let query = supabase
    .from("imported_pages")
    .select("id, markdown_content, import_jobs!inner(organization_id)")
    .eq("import_jobs.organization_id", orgId);

  if (options.importJobId) {
    query = query.eq("import_job_id", options.importJobId);
  }

  const { data: pages } = await query;

  return (
    pages?.filter((page) => page.markdown_content?.trim()).length ?? 0
  );
}
