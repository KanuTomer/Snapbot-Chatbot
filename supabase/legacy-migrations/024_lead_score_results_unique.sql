create unique index if not exists lead_score_results_org_visitor_unique
  on public.lead_score_results (organization_id, visitor_id);
