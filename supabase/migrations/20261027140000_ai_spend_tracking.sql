-- AI spend tracking (27 Oct 2026). Every Gemini call made for an organization
-- is recorded with its token counts and a USD cost computed from
-- `ai_model_prices` at insert time. Spend only "counts" inside tracking
-- windows that the team starts, pauses and resumes per organization; events
-- outside a window are still kept so the history is complete.
--
-- All three tables are server-only: RLS is on with no policies, and the app
-- reads and writes them through the service-role client after checking
-- organization access.

create table public.ai_model_prices (
  model text primary key,
  input_usd_per_million numeric(12, 6) not null check (input_usd_per_million >= 0),
  -- Thinking tokens are billed at the output rate.
  output_usd_per_million numeric(12, 6) not null default 0 check (output_usd_per_million >= 0),
  source text,
  updated_at timestamptz not null default now()
);

comment on table public.ai_model_prices is
  'USD per 1M tokens for each model, standard (non-batch) Vertex AI rates. Used to cost ai_usage_events at insert time.';

-- Vertex AI standard rates for the models in use, checked 27 Oct 2026.
-- Models without a row are still recorded, with cost_usd left null.
insert into public.ai_model_prices (model, input_usd_per_million, output_usd_per_million, source)
values
  ('gemini-3.1-flash-lite', 0.25, 1.50, 'Vertex AI pricing, 27 Oct 2026'),
  ('gemini-embedding-001', 0.15, 0, 'Vertex AI pricing, 27 Oct 2026');

create table public.ai_usage_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in (
    'chat', 'chat_fallback', 'query_embedding', 'index_embedding', 'qualification', 'faq'
  )),
  model text not null,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  thinking_tokens integer not null default 0 check (thinking_tokens >= 0),
  -- True when the provider returned no token count and it was estimated.
  tokens_estimated boolean not null default false,
  cost_usd numeric(14, 8),
  created_at timestamptz not null default now()
);

create index ai_usage_events_org_created_idx
  on public.ai_usage_events (organization_id, created_at);

create or replace function private.cost_ai_usage_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select round(
           (new.input_tokens * p.input_usd_per_million
            + (new.output_tokens + new.thinking_tokens) * p.output_usd_per_million)
           / 1000000.0,
           8)
    into new.cost_usd
    from public.ai_model_prices p
   where p.model = new.model;
  return new;
end;
$$;

revoke all on function private.cost_ai_usage_event()
  from public, anon, authenticated, service_role;

create trigger ai_usage_events_cost
  before insert on public.ai_usage_events
  for each row execute function private.cost_ai_usage_event();

create table public.org_spend_windows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  started_at timestamptz not null default now(),
  started_by uuid references auth.users(id) on delete set null,
  paused_at timestamptz,
  paused_by uuid references auth.users(id) on delete set null,
  check (paused_at is null or paused_at >= started_at)
);

-- At most one running window per organization, so windows never overlap.
create unique index org_spend_windows_one_open_idx
  on public.org_spend_windows (organization_id)
  where paused_at is null;

create index org_spend_windows_org_idx
  on public.org_spend_windows (organization_id, started_at);

alter table public.ai_model_prices enable row level security;
alter table public.ai_usage_events enable row level security;
alter table public.org_spend_windows enable row level security;

revoke all on public.ai_model_prices from anon, authenticated;
revoke all on public.ai_usage_events from anon, authenticated;
revoke all on public.org_spend_windows from anon, authenticated;

-- Spend summary for one organization. Only events inside a window count;
-- daily totals use IST calendar days.
create or replace function public.org_ai_spend_summary(
  p_organization_id uuid,
  p_days integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with windows as (
    select started_at,
           paused_at,
           coalesce(paused_at, 'infinity'::timestamptz) as ended_at
      from public.org_spend_windows
     where organization_id = p_organization_id
  ),
  tracked as (
    select e.*
      from public.ai_usage_events e
     where e.organization_id = p_organization_id
       and exists (
         select 1 from windows w
          where e.created_at >= w.started_at and e.created_at < w.ended_at
       )
  ),
  running as (
    select started_at from windows where paused_at is null
  )
  select jsonb_build_object(
    'runningSince', (select started_at from running),
    'lastPausedAt', (select max(paused_at) from windows),
    'windowCount', (select count(*) from windows),
    'currentWindowUsd', coalesce((
      select sum(t.cost_usd) from tracked t, running r where t.created_at >= r.started_at
    ), 0),
    'trackedUsd', coalesce((select sum(cost_usd) from tracked), 0),
    'untrackedUsd', coalesce((
      select sum(e.cost_usd)
        from public.ai_usage_events e
       where e.organization_id = p_organization_id
    ), 0) - coalesce((select sum(cost_usd) from tracked), 0),
    'unpricedEvents', (select count(*) from tracked where cost_usd is null),
    'estimatedEvents', (select count(*) from tracked where tokens_estimated),
    'byKind', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', k.kind,
               'events', k.events,
               'inputTokens', k.input_tokens,
               'outputTokens', k.output_tokens,
               'usd', k.usd
             ) order by k.usd desc, k.kind)
        from (
          select kind,
                 count(*) as events,
                 sum(input_tokens) as input_tokens,
                 sum(output_tokens + thinking_tokens) as output_tokens,
                 coalesce(sum(cost_usd), 0) as usd
            from tracked
           group by kind
        ) k
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object(
               'day', d.day,
               'events', d.events,
               'usd', d.usd
             ) order by d.day desc)
        from (
          select (created_at at time zone 'Asia/Kolkata')::date as day,
                 count(*) as events,
                 coalesce(sum(cost_usd), 0) as usd
            from tracked
           where created_at >= now() - make_interval(days => greatest(p_days, 1))
           group by 1
        ) d
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.org_ai_spend_summary(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.org_ai_spend_summary(uuid, integer) to service_role;

-- Tracked spend for every organization, for the projects list.
create or replace function public.ai_spend_by_organization()
returns table (
  organization_id uuid,
  running_since timestamptz,
  current_window_usd numeric,
  tracked_usd numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id,
         open_w.started_at,
         coalesce(sum(e.cost_usd) filter (where e.created_at >= open_w.started_at), 0),
         coalesce(sum(e.cost_usd), 0)
    from public.organizations o
    left join public.org_spend_windows open_w
      on open_w.organization_id = o.id and open_w.paused_at is null
    left join public.org_spend_windows w
      on w.organization_id = o.id
    left join public.ai_usage_events e
      on e.organization_id = o.id
     and e.created_at >= w.started_at
     and e.created_at < coalesce(w.paused_at, 'infinity'::timestamptz)
   group by o.id, open_w.started_at;
$$;

revoke all on function public.ai_spend_by_organization()
  from public, anon, authenticated;
grant execute on function public.ai_spend_by_organization() to service_role;
