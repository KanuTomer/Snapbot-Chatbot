export function orgKnowledgeHref(orgId: string, query?: string): string {
  const params = new URLSearchParams();
  params.set("orgId", orgId);
  if (query?.trim()) {
    params.set("query", query.trim());
  }
  return `/knowledge?${params.toString()}`;
}
