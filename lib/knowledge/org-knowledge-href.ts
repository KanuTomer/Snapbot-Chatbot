/** A project's Pages view (Knowledge → Pages), optionally filtered by a search. */
export function orgKnowledgeHref(orgId: string, query?: string): string {
  const params = new URLSearchParams();
  if (query?.trim()) {
    params.set("query", query.trim());
  }
  const search = params.toString();
  return `/organizations/${orgId}/knowledge${search ? `?${search}` : ""}`;
}
