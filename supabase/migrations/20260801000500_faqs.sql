-- FAQ set status
create type public.faq_set_status as enum ('draft', 'published');

-- FAQ generation status
create type public.faq_generation_status as enum ('pending', 'generating', 'completed', 'failed');

-- FAQ sets (a batch of generated FAQs)
create table public.faq_sets (
  id uuid default gen_random_uuid() primary key,
  organization_id uuid references public.organizations on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  import_job_id uuid references public.import_jobs on delete set null,
  title text not null,
  status public.faq_set_status default 'draft' not null,
  generation_status public.faq_generation_status default 'pending' not null,
  error_message text,
  faq_count integer default 0 not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  published_at timestamptz
);

-- Individual FAQs
create table public.faqs (
  id uuid default gen_random_uuid() primary key,
  faq_set_id uuid references public.faq_sets on delete cascade not null,
  organization_id uuid references public.organizations on delete cascade not null,
  question text not null,
  answer text not null,
  sort_order integer not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Indexes
create index faq_sets_organization_id_idx on public.faq_sets (organization_id);
create index faq_sets_status_idx on public.faq_sets (status);
create index faqs_faq_set_id_idx on public.faqs (faq_set_id);
create index faqs_organization_id_idx on public.faqs (organization_id);
create index faqs_sort_order_idx on public.faqs (faq_set_id, sort_order);

-- Updated_at triggers
create trigger faq_sets_updated_at
  before update on public.faq_sets
  for each row execute function public.set_updated_at();

create trigger faqs_updated_at
  before update on public.faqs
  for each row execute function public.set_updated_at();

-- Row Level Security
alter table public.faq_sets enable row level security;
alter table public.faqs enable row level security;

-- FAQ sets policies
create policy "Members can view organization faq sets"
  on public.faq_sets for select
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = faq_sets.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can create faq sets"
  on public.faq_sets for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.organization_members
      where organization_id = faq_sets.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can update organization faq sets"
  on public.faq_sets for update
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = faq_sets.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can delete organization faq sets"
  on public.faq_sets for delete
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = faq_sets.organization_id
        and user_id = auth.uid()
    )
  );

-- FAQs policies
create policy "Members can view organization faqs"
  on public.faqs for select
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = faqs.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can insert organization faqs"
  on public.faqs for insert
  with check (
    exists (
      select 1 from public.organization_members
      where organization_id = faqs.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can update organization faqs"
  on public.faqs for update
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = faqs.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can delete organization faqs"
  on public.faqs for delete
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = faqs.organization_id
        and user_id = auth.uid()
    )
  );
