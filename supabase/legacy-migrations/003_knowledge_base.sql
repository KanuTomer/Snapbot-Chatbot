-- Search indexes for knowledge base queries
create index imported_pages_title_idx on public.imported_pages (title);
create index imported_pages_url_idx on public.imported_pages (url);
create index imported_pages_created_at_idx on public.imported_pages (created_at desc);

-- Allow org members to delete imported pages
create policy "Members can delete imported pages"
  on public.imported_pages for delete
  using (
    exists (
      select 1 from public.import_jobs ij
      join public.organization_members om on om.organization_id = ij.organization_id
      where ij.id = imported_pages.import_job_id
        and om.user_id = auth.uid()
    )
  );
