-- Spend: where each AI call came from, cycles and Clear.
-- Team: a name for each staff member.
-- Widget: dark mode that follows the client's site.

-- Spend -----------------------------------------------------------------------

-- widget: client traffic. tester: the dashboard's Chat tester and knowledge
-- search, which don't count as spend. system: indexing and FAQ generation.
alter table public.ai_usage_events
  add column source text not null default 'widget'
  check (source in ('widget', 'tester', 'system'));

-- Earlier tester traffic can't be told apart and stays counted as widget.
update public.ai_usage_events
   set source = 'system'
 where kind in ('index_embedding', 'faq');

create table public.org_spend_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  cycle_mode text not null default 'manual' check (cycle_mode in ('manual', 'monthly')),
  -- 28 at most, so every month has the day.
  cycle_day integer not null default 1 check (cycle_day between 1 and 28),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Clear starts a new cycle; the usage records are kept.
create table public.org_spend_clears (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  cleared_at timestamptz not null default now(),
  cleared_by uuid references auth.users(id) on delete set null
);

create index org_spend_clears_org_idx
  on public.org_spend_clears (organization_id, cleared_at);

alter table public.org_spend_settings enable row level security;
alter table public.org_spend_clears enable row level security;

revoke all on public.org_spend_settings from anon, authenticated;
revoke all on public.org_spend_clears from anon, authenticated;

-- The latest start of a monthly cycle at or before p_at, on IST calendar days.
create or replace function private.spend_monthly_boundary(p_day integer, p_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (
    case
      when extract(day from l.at_ist) >= p_day then date_trunc('month', l.at_ist)
      else date_trunc('month', l.at_ist - interval '1 month')
    end + make_interval(days => p_day - 1)
  ) at time zone 'Asia/Kolkata'
  from (select p_at at time zone 'Asia/Kolkata' as at_ist) l;
$$;

-- When the current cycle began: the later of the last Clear and the last
-- monthly boundary. Null means a manual cycle that has never been cleared.
create or replace function private.org_spend_cycle_start(p_organization_id uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    (select max(c.cleared_at)
       from public.org_spend_clears c
      where c.organization_id = p_organization_id),
    (select private.spend_monthly_boundary(s.cycle_day, now())
       from public.org_spend_settings s
      where s.organization_id = p_organization_id and s.cycle_mode = 'monthly')
  );
$$;

revoke all on function private.spend_monthly_boundary(integer, timestamptz)
  from public, anon, authenticated;
revoke all on function private.org_spend_cycle_start(uuid)
  from public, anon, authenticated;

-- Spend summary for one organization. Only non-tester events inside a window
-- count; by-type and daily cover the current cycle; daily uses IST days.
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
       and e.source <> 'tester'
       and exists (
         select 1 from windows w
          where e.created_at >= w.started_at and e.created_at < w.ended_at
       )
  ),
  running as (
    select started_at from windows where paused_at is null
  ),
  cycle as (
    select private.org_spend_cycle_start(p_organization_id) as started_at
  ),
  cycle_tracked as (
    select t.*
      from tracked t, cycle c
     where c.started_at is null or t.created_at >= c.started_at
  ),
  settings as (
    select cycle_mode, cycle_day
      from public.org_spend_settings
     where organization_id = p_organization_id
  ),
  first_start as (
    select min(started_at) as at from windows
  ),
  boundaries as (
    select c.cleared_at as at
      from public.org_spend_clears c
     where c.organization_id = p_organization_id
    union
    select b.at_ist at time zone 'Asia/Kolkata'
      from settings s
      cross join first_start f
      cross join lateral generate_series(
        private.spend_monthly_boundary(s.cycle_day, f.at) at time zone 'Asia/Kolkata',
        now() at time zone 'Asia/Kolkata',
        interval '1 month'
      ) as b(at_ist)
     where s.cycle_mode = 'monthly' and f.at is not null
  ),
  cycle_starts as (
    select at from first_start where at is not null
    union
    select b.at from boundaries b, first_start f where f.at is null or b.at > f.at
  ),
  cycles as (
    select at as started_at, lead(at) over (order by at) as ended_at
      from cycle_starts
  ),
  past_cycles as (
    select * from cycles where ended_at is not null order by started_at desc limit 24
  )
  select jsonb_build_object(
    'runningSince', (select started_at from running),
    'lastPausedAt', (select max(paused_at) from windows),
    'windowCount', (select count(*) from windows),
    'currentWindowUsd', coalesce((
      select sum(t.cost_usd) from cycle_tracked t, running r where t.created_at >= r.started_at
    ), 0),
    'trackedUsd', coalesce((select sum(cost_usd) from tracked), 0),
    'untrackedUsd', coalesce((
      select sum(e.cost_usd)
        from public.ai_usage_events e
       where e.organization_id = p_organization_id and e.source <> 'tester'
    ), 0) - coalesce((select sum(cost_usd) from tracked), 0),
    'unpricedEvents', (select count(*) from tracked where cost_usd is null),
    'estimatedEvents', (select count(*) from tracked where tokens_estimated),
    'cycleMode', coalesce((select cycle_mode from settings), 'manual'),
    'cycleDay', coalesce((select cycle_day from settings), 1),
    'cycleStartedAt', (select started_at from cycle),
    'cycleUsd', coalesce((select sum(cost_usd) from cycle_tracked), 0),
    'testerUsd', coalesce((
      select sum(e.cost_usd)
        from public.ai_usage_events e, cycle c
       where e.organization_id = p_organization_id
         and e.source = 'tester'
         and (c.started_at is null or e.created_at >= c.started_at)
    ), 0),
    'pastCycles', coalesce((
      select jsonb_agg(jsonb_build_object(
               'startedAt', p.started_at,
               'endedAt', p.ended_at,
               'events', p.events,
               'usd', p.usd
             ) order by p.started_at desc)
        from (
          select pc.started_at,
                 pc.ended_at,
                 count(t.id) as events,
                 coalesce(sum(t.cost_usd), 0) as usd
            from past_cycles pc
            left join tracked t
              on t.created_at >= pc.started_at and t.created_at < pc.ended_at
           group by pc.started_at, pc.ended_at
        ) p
    ), '[]'::jsonb),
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
            from cycle_tracked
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
            from cycle_tracked
           where created_at >= now() - make_interval(days => greatest(p_days, 1))
           group by 1
        ) d
    ), '[]'::jsonb)
  );
$$;

-- Tracked spend for every organization, for the projects list. The current
-- window figure restarts with each cycle.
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
         coalesce(sum(e.cost_usd) filter (
           where e.created_at >= greatest(open_w.started_at, private.org_spend_cycle_start(o.id))
         ), 0),
         coalesce(sum(e.cost_usd), 0)
    from public.organizations o
    left join public.org_spend_windows open_w
      on open_w.organization_id = o.id and open_w.paused_at is null
    left join public.org_spend_windows w
      on w.organization_id = o.id
    left join public.ai_usage_events e
      on e.organization_id = o.id
     and e.source <> 'tester'
     and e.created_at >= w.started_at
     and e.created_at < coalesce(w.paused_at, 'infinity'::timestamptz)
   group by o.id, open_w.started_at;
$$;

-- Team ------------------------------------------------------------------------

alter table public.staff
  add column display_name text
  check (display_name is null or char_length(display_name) between 1 and 80);

-- Widget ----------------------------------------------------------------------

-- fixed: always the chosen theme. auto: switch to dark_colors on dark sites.
alter table public.widget_settings
  add column color_mode text not null default 'fixed'
    check (color_mode in ('fixed', 'auto')),
  add column dark_colors jsonb;
