-- Widget "last seen" (28 Oct 2026). Each accepted widget request from an
-- approved website records the origin and time, so the Integration page can
-- show whether the widget is actually installed and loading on each site.
--
-- Server-only: RLS is on with no policies. Widget routes write through the
-- service-role client; the dashboard reads after checking membership.

create table public.widget_last_seen (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  origin text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (organization_id, origin)
);

comment on table public.widget_last_seen is
  'Latest accepted widget request per organization and website origin.';

alter table public.widget_last_seen enable row level security;
revoke all on public.widget_last_seen from anon, authenticated;

-- Upsert, writing at most once per five minutes per origin: a page load makes
-- several widget requests and the exact second does not matter.
create function public.record_widget_seen(p_organization_id uuid, p_origin text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.widget_last_seen (organization_id, origin)
  values (p_organization_id, p_origin)
  on conflict (organization_id, origin) do update
     set last_seen_at = now()
   where public.widget_last_seen.last_seen_at < now() - interval '5 minutes'
$$;

revoke all on function public.record_widget_seen(uuid, text) from public, anon, authenticated;
grant execute on function public.record_widget_seen(uuid, text) to service_role;
