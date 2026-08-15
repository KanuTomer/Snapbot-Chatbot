-- Widget visitor identity + per-open sessions (analytics; writes via service role)

create table if not exists public.widget_visitors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  widget_id uuid not null,
  anonymous_cookie text not null,
  visit_count int not null default 1,
  first_visit_at timestamptz not null default now(),
  last_visit_at timestamptz not null default now(),
  is_returning boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint widget_visitors_org_cookie_unique unique (organization_id, anonymous_cookie)
);

create index if not exists widget_visitors_org_idx
  on public.widget_visitors (organization_id);

create table if not exists public.widget_sessions (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null references public.widget_visitors (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  widget_id uuid not null,
  referrer text,
  landing_page text,
  current_page text,
  browser text,
  os text,
  device text,
  language text,
  timezone text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create index if not exists widget_sessions_org_created_idx
  on public.widget_sessions (organization_id, created_at desc);

create index if not exists widget_sessions_visitor_idx
  on public.widget_sessions (visitor_id);

alter table public.widget_visitors enable row level security;
alter table public.widget_sessions enable row level security;

create policy "Org members can read widget visitors"
  on public.widget_visitors for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = widget_visitors.organization_id
        and om.user_id = auth.uid()
    )
  );

create policy "Org members can read widget sessions"
  on public.widget_sessions for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = widget_sessions.organization_id
        and om.user_id = auth.uid()
    )
  );
