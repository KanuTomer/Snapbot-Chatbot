-- Import job status enum
create type public.import_job_status as enum ('pending', 'processing', 'completed', 'failed');

-- Website import jobs
create table public.import_jobs (
  id uuid default gen_random_uuid() primary key,
  organization_id uuid references public.organizations on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  source_url text not null,
  status public.import_job_status default 'pending' not null,
  page_count integer default 0 not null,
  error_message text,
  firecrawl_job_id text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  completed_at timestamptz
);

-- Imported pages from crawl results
create table public.imported_pages (
  id uuid default gen_random_uuid() primary key,
  import_job_id uuid references public.import_jobs on delete cascade not null,
  title text,
  url text not null,
  markdown_content text,
  created_at timestamptz default now() not null
);

-- Indexes
create index import_jobs_organization_id_idx on public.import_jobs (organization_id);
create index import_jobs_user_id_idx on public.import_jobs (user_id);
create index import_jobs_status_idx on public.import_jobs (status);
create index imported_pages_import_job_id_idx on public.imported_pages (import_job_id);

-- Updated_at trigger for import_jobs
create trigger import_jobs_updated_at
  before update on public.import_jobs
  for each row execute function public.set_updated_at();

-- Row Level Security
alter table public.import_jobs enable row level security;
alter table public.imported_pages enable row level security;

-- Import jobs policies
create policy "Members can view organization import jobs"
  on public.import_jobs for select
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = import_jobs.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can create import jobs"
  on public.import_jobs for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.organization_members
      where organization_id = import_jobs.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can update organization import jobs"
  on public.import_jobs for update
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = import_jobs.organization_id
        and user_id = auth.uid()
    )
  );

-- Imported pages policies
create policy "Members can view imported pages"
  on public.imported_pages for select
  using (
    exists (
      select 1 from public.import_jobs ij
      join public.organization_members om on om.organization_id = ij.organization_id
      where ij.id = imported_pages.import_job_id
        and om.user_id = auth.uid()
    )
  );

create policy "Members can insert imported pages"
  on public.imported_pages for insert
  with check (
    exists (
      select 1 from public.import_jobs ij
      join public.organization_members om on om.organization_id = ij.organization_id
      where ij.id = imported_pages.import_job_id
        and om.user_id = auth.uid()
    )
  );
