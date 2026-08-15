-- LeadMaster Phase 4: shared Telegram bot notifications, nightly analytics
-- rollups, and a shared Postgres GeoIP cache.
-- Apply in Supabase SQL editor / migration runner.

-- ============================================================================
-- 4.1 Telegram (shared bot + claim-then-send)
-- ============================================================================

create table if not exists public.telegram_integrations (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  chat_id text,
  connect_token text,
  connect_token_expires_at timestamptz,
  notify_threshold text not null default 'hot'
    check (notify_threshold in ('warm', 'hot', 'very_hot')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Connect tokens are looked up bot-wide (shared bot across all orgs), so the
-- token itself must be globally unique while unset ones stay null.
create unique index if not exists telegram_integrations_connect_token_uidx
  on public.telegram_integrations (connect_token)
  where connect_token is not null;

alter table public.telegram_integrations enable row level security;

create policy "Org members can read telegram integrations"
  on public.telegram_integrations for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = telegram_integrations.organization_id
        and om.user_id = auth.uid()
    )
  );

-- notification_logs already exists (027_leadmaster_phase3.sql) for WhatsApp
-- quick-connect. Extend it for Telegram hot-lead alerts: add an error column
-- and allow the 'telegram' channel value.
alter table public.notification_logs
  add column if not exists error text;

alter table public.notification_logs
  drop constraint if exists notification_logs_channel_check;

alter table public.notification_logs
  add constraint notification_logs_channel_check
  check (channel in ('whatsapp', 'email', 'sms', 'telegram'));

-- Track the last category we alerted on so the worker can claim-then-send
-- exactly once per category transition (never send-then-update).
alter table public.lead_score_results
  add column if not exists last_notified_category text,
  add column if not exists last_notified_at timestamptz;

-- ============================================================================
-- 4.2 Nightly analytics rollups + KB insight snapshots
-- ============================================================================

create table if not exists public.analytics_daily_rollups (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  date date not null,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, date)
);

alter table public.analytics_daily_rollups enable row level security;

create policy "Org members can read analytics daily rollups"
  on public.analytics_daily_rollups for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = analytics_daily_rollups.organization_id
        and om.user_id = auth.uid()
    )
  );

create table if not exists public.kb_insights_snapshots (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  computed_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);

alter table public.kb_insights_snapshots enable row level security;

create policy "Org members can read kb insights snapshots"
  on public.kb_insights_snapshots for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = kb_insights_snapshots.organization_id
        and om.user_id = auth.uid()
    )
  );

-- ============================================================================
-- 4.3 Shared Postgres GeoIP cache
-- ============================================================================

create table if not exists public.geoip_cache (
  ip_hash text primary key,
  payload jsonb not null,
  expires_at timestamptz not null
);

create index if not exists geoip_cache_expires_idx
  on public.geoip_cache (expires_at);

alter table public.geoip_cache enable row level security;

-- No member SELECT policy on purpose: this cache stores resolved geo data
-- keyed by hashed IP and is only ever read/written by server code via the
-- service role (createAdminClient), which bypasses RLS. Members get zero
-- access by default (deny-by-default, no policies defined).
