-- Durable, least-privilege preparation/completion pipeline for hosted chat.
-- This migration is intentionally safe to run after the normalized legacy chain.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.widget_settings
  add column if not exists approved_origins text[] not null default '{}'::text[];

alter table public.organizations
  add column if not exists widget_key_version integer not null default 1;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'organizations_widget_key_version_positive'
      and conrelid = 'public.organizations'::regclass
  ) then
    alter table public.organizations
      add constraint organizations_widget_key_version_positive
      check (widget_key_version >= 1);
  end if;
end
$$;

create or replace function private.enforce_widget_key_version()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.widget_key is distinct from old.widget_key then
    new.widget_key_version := old.widget_key_version + 1;
  else
    new.widget_key_version := old.widget_key_version;
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_enforce_widget_key_version on public.organizations;
create trigger organizations_enforce_widget_key_version
before update of widget_key, widget_key_version on public.organizations
for each row execute function private.enforce_widget_key_version();

create table if not exists public.chat_request_reservations (
  request_id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  billing_user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  visitor_id uuid references public.widget_visitors(id) on delete set null,
  session_id uuid references public.widget_sessions(id) on delete set null,
  surface text not null check (surface in ('widget', 'dashboard')),
  period text not null,
  message_cost integer not null default 1 check (message_cost > 0),
  credit_cost numeric not null default 1 check (credit_cost > 0),
  status text not null default 'reserved'
    check (status in ('reserved', 'completed', 'released', 'expired')),
  widget_key_version integer,
  expires_at timestamptz not null,
  completed_at timestamptz,
  released_at timestamptz,
  release_reason text,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  updated_at timestamptz not null default pg_catalog.clock_timestamp()
);

create index if not exists chat_request_reservations_organization_idx
  on public.chat_request_reservations (organization_id);
create index if not exists chat_request_reservations_billing_user_idx
  on public.chat_request_reservations (billing_user_id);
create index if not exists chat_request_reservations_subscription_idx
  on public.chat_request_reservations (subscription_id);
create index if not exists chat_request_reservations_visitor_idx
  on public.chat_request_reservations (visitor_id) where visitor_id is not null;
create index if not exists chat_request_reservations_session_idx
  on public.chat_request_reservations (session_id) where session_id is not null;
create index if not exists chat_request_reservations_active_idx
  on public.chat_request_reservations (subscription_id, period, expires_at)
  where status = 'reserved';
create unique index if not exists chat_request_reservations_one_session_in_flight
  on public.chat_request_reservations (session_id)
  where session_id is not null and status = 'reserved';

alter table public.chat_request_reservations enable row level security;
revoke all on table public.chat_request_reservations from public, anon, authenticated;
grant select, insert, update, delete on table public.chat_request_reservations to service_role;

create table if not exists public.chat_request_results (
  request_id uuid primary key references public.chat_request_reservations(request_id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  visitor_id uuid references public.widget_visitors(id) on delete set null,
  session_id uuid references public.widget_sessions(id) on delete set null,
  result_payload jsonb not null default '{}'::jsonb,
  postprocess_payload jsonb not null default '{}'::jsonb,
  postprocess_state jsonb not null default '{}'::jsonb,
  postprocess_attempts integer not null default 0 check (postprocess_attempts >= 0),
  postprocess_last_error_class text,
  postprocess_available_at timestamptz not null default pg_catalog.clock_timestamp(),
  queue_message_id bigint unique,
  postprocess_completed_at timestamptz,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  updated_at timestamptz not null default pg_catalog.clock_timestamp()
);

create index if not exists chat_request_results_organization_idx
  on public.chat_request_results (organization_id);
create index if not exists chat_request_results_visitor_idx
  on public.chat_request_results (visitor_id) where visitor_id is not null;
create index if not exists chat_request_results_session_idx
  on public.chat_request_results (session_id) where session_id is not null;
create index if not exists chat_request_results_available_idx
  on public.chat_request_results (postprocess_available_at)
  where postprocess_completed_at is null;

alter table public.chat_request_results enable row level security;
revoke all on table public.chat_request_results from public, anon, authenticated;
grant select, insert, update, delete on table public.chat_request_results to service_role;

alter table public.chat_messages add column if not exists request_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'chat_messages_request_id_fkey'
      and conrelid = 'public.chat_messages'::regclass
  ) then
    alter table public.chat_messages
      add constraint chat_messages_request_id_fkey
      foreign key (request_id) references public.chat_request_reservations(request_id)
      on delete set null;
  end if;
end
$$;

create unique index if not exists chat_messages_request_type_unique
  on public.chat_messages (request_id, message_type)
  where request_id is not null;

alter table public.qualification_turns add column if not exists request_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
     where conname = 'qualification_turns_request_id_fkey'
       and conrelid = 'public.qualification_turns'::regclass
  ) then
    alter table public.qualification_turns
      add constraint qualification_turns_request_id_fkey
      foreign key (request_id) references public.chat_request_reservations(request_id)
      on delete set null;
  end if;
end
$$;
create unique index if not exists qualification_turns_request_unique
  on public.qualification_turns (request_id);

alter table public.chunk_retrieval_logs add column if not exists request_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
     where conname = 'chunk_retrieval_logs_request_id_fkey'
       and conrelid = 'public.chunk_retrieval_logs'::regclass
  ) then
    alter table public.chunk_retrieval_logs
      add constraint chunk_retrieval_logs_request_id_fkey
      foreign key (request_id) references public.chat_request_reservations(request_id)
      on delete set null;
  end if;
end
$$;
create unique index if not exists chunk_retrieval_logs_request_chunk_unique
  on public.chunk_retrieval_logs (request_id, chunk_id);

create extension if not exists pgmq;

do $$
begin
  if not exists (select 1 from pgmq.meta where queue_name = 'chat_postprocess') then
    perform pgmq.create('chat_postprocess');
  end if;
end
$$;

revoke all on schema pgmq from public, anon, authenticated;
revoke all on table pgmq.q_chat_postprocess from public, anon, authenticated;
revoke all on table pgmq.a_chat_postprocess from public, anon, authenticated;

create or replace function private.normalized_exact_origin(p_origin text)
returns text
language plpgsql
immutable
strict
security invoker
set search_path = ''
as $$
declare
  v_origin text := pg_catalog.lower(pg_catalog.btrim(p_origin));
  v_port text;
begin
  if pg_catalog.right(v_origin, 1) = '/' then
    v_origin := pg_catalog.left(v_origin, pg_catalog.length(v_origin) - 1);
  end if;

  if v_origin ~ '^https://[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]{1,5})?$'
     or v_origin ~ '^http://localhost(?::[0-9]{1,5})?$'
     or v_origin ~ '^http://127[.]0[.]0[.]1(?::[0-9]{1,5})?$'
     or v_origin ~ '^http://\[::1\](?::[0-9]{1,5})?$' then
    v_port := substring(v_origin from ':([0-9]+)$');
    if v_port is not null and v_port::integer > 65535 then
      return null;
    end if;
    return v_origin;
  end if;
  return null;
end;
$$;

create or replace function private.widget_origin_allowed(
  p_origin text,
  p_approved_origins text[]
)
returns boolean
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_origin text := private.normalized_exact_origin(p_origin);
  v_scheme text;
  v_host text;
  v_port text;
  v_entry text;
  v_pattern text;
  v_suffix text;
begin
  if v_origin is null
     or p_approved_origins is null
     or pg_catalog.cardinality(p_approved_origins) = 0 then
    return false;
  end if;

  v_scheme := substring(v_origin from '^(https?)://');
  v_host := substring(v_origin from '^https?://([^:]+)');
  v_port := substring(v_origin from '^https?://[^:]+(:[0-9]+)$');
  v_port := coalesce(v_port, '');

  foreach v_entry in array p_approved_origins loop
    v_pattern := pg_catalog.lower(pg_catalog.btrim(v_entry));
    if pg_catalog.right(v_pattern, 1) = '/' then
      v_pattern := pg_catalog.left(v_pattern, pg_catalog.length(v_pattern) - 1);
    end if;

    if pg_catalog.strpos(v_pattern, '*.') = 0 then
      if private.normalized_exact_origin(v_pattern) = v_origin then
        return true;
      end if;
    elsif v_pattern ~ '^https://[*][.][a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]{1,5})?$' then
      v_suffix := substring(v_pattern from '^https://[*][.]([^:]+)');
      if v_scheme = 'https'
         and v_host <> v_suffix
         and pg_catalog.right(v_host, pg_catalog.length(v_suffix) + 1) = '.' || v_suffix
         and v_port = coalesce(
           substring(v_pattern from '^https://[*][.][^:]+(:[0-9]+)$'),
           ''
         ) then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$;

create or replace function private.widget_origin_patterns_valid(p_patterns text[])
returns boolean
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_entry text;
  v_pattern text;
  v_port text;
begin
  if p_patterns is null then
    return false;
  end if;
  foreach v_entry in array p_patterns loop
    v_pattern := pg_catalog.lower(pg_catalog.btrim(v_entry));
    if pg_catalog.right(v_pattern, 1) = '/' then
      v_pattern := pg_catalog.left(v_pattern, pg_catalog.length(v_pattern) - 1);
    end if;
    if private.normalized_exact_origin(v_pattern) is null
       and v_pattern !~ '^https://[*][.][a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]{1,5})?$' then
      return false;
    end if;
    if pg_catalog.strpos(v_pattern, '*.') > 0 then
      v_port := substring(v_pattern from ':([0-9]+)$');
      if v_port is not null and v_port::integer > 65535 then
        return false;
      end if;
    end if;
  end loop;
  return true;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
     where conname = 'widget_settings_approved_origins_valid'
       and conrelid = 'public.widget_settings'::regclass
  ) then
    alter table public.widget_settings
      add constraint widget_settings_approved_origins_valid
      check (private.widget_origin_patterns_valid(approved_origins));
  end if;
end
$$;

create or replace function private.refund_expired_chat_reservations(p_subscription_id uuid)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_refund numeric := 0;
begin
  with expired as (
    update public.chat_request_reservations
       set status = 'expired',
           released_at = pg_catalog.clock_timestamp(),
           release_reason = 'reservation_expired',
           updated_at = pg_catalog.clock_timestamp()
     where subscription_id = p_subscription_id
       and status = 'reserved'
       and expires_at <= pg_catalog.clock_timestamp()
    returning credit_cost
  )
  select coalesce(pg_catalog.sum(credit_cost), 0)
    into v_refund
    from expired;

  if v_refund > 0 then
    update public.subscriptions
       set credits_remaining = credits_remaining + v_refund,
           updated_at = pg_catalog.clock_timestamp()
     where id = p_subscription_id;
  end if;
  return v_refund;
end;
$$;

create or replace function private.refund_expired_session_reservations(
  p_organization_id uuid,
  p_session_id uuid
)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row record;
  v_refund numeric := 0;
begin
  if p_session_id is null then
    return 0;
  end if;

  -- Serialize cleanup/reservation for the same session before taking billing locks.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_session_id::text, 9137)
  );
  for v_row in
    select r.request_id, r.subscription_id, r.credit_cost
      from public.chat_request_reservations r
     where r.organization_id = p_organization_id
       and r.session_id = p_session_id
       and r.status = 'reserved'
       and r.expires_at <= pg_catalog.clock_timestamp()
     order by r.subscription_id, r.request_id
  loop
    perform 1 from public.subscriptions s
     where s.id = v_row.subscription_id for update;
    update public.chat_request_reservations
       set status = 'expired',
           released_at = pg_catalog.clock_timestamp(),
           release_reason = 'reservation_expired',
           updated_at = pg_catalog.clock_timestamp()
     where request_id = v_row.request_id
       and status = 'reserved';
    if found then
      update public.subscriptions
         set credits_remaining = credits_remaining + v_row.credit_cost,
             updated_at = pg_catalog.clock_timestamp()
       where id = v_row.subscription_id;
      v_refund := v_refund + v_row.credit_cost;
    end if;
  end loop;
  return v_refund;
end;
$$;

drop policy if exists "Authenticated users can read kb uploads" on storage.objects;
drop policy if exists "Authenticated users can upload kb uploads" on storage.objects;
drop policy if exists "Authenticated users can update kb uploads" on storage.objects;
drop policy if exists "Authenticated users can delete kb uploads" on storage.objects;

create or replace function private.reserve_chat_request(
  p_request_id uuid,
  p_organization_id uuid,
  p_billing_user_id uuid,
  p_visitor_id uuid,
  p_session_id uuid,
  p_surface text,
  p_widget_key_version integer,
  p_reservation_ttl_seconds integer,
  p_conversation_state jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_usage public.usage_tracking%rowtype;
  v_existing public.chat_request_reservations%rowtype;
  v_model text;
  v_key text;
  v_user_model text;
  v_period text := pg_catalog.to_char(
    pg_catalog.clock_timestamp() at time zone 'UTC', 'YYYY-MM'
  );
  v_reserved_messages integer := 0;
  v_knowledge_revision bigint := 1;
  v_maintenance boolean := false;
  v_started_at timestamptz := pg_catalog.clock_timestamp();
  v_model_started_at timestamptz;
  v_billing_ms numeric := 0;
  v_model_key_ms numeric := 0;
begin
  if p_request_id is null
     or p_organization_id is null
     or p_billing_user_id is null
     or p_surface is null
     or p_surface not in ('widget', 'dashboard') then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'invalid_request'
    );
  end if;

  if p_session_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('chat-session:' || p_session_id::text, 0)
    );
    perform private.refund_expired_session_reservations(
      p_organization_id, p_session_id
    );
    if exists (
      select 1
        from public.chat_request_reservations r
       where r.session_id = p_session_id
         and r.status = 'reserved'
         and r.request_id <> p_request_id
    ) then
      return pg_catalog.jsonb_build_object(
        'authorized', true,
        'allowed', false,
        'reason', 'session_in_flight',
        'retryAfterSeconds', 1
      );
    end if;
  end if;

  select coalesce((ss.value #>> '{}')::boolean, false)
    into v_maintenance
    from public.system_settings as ss
   where ss.key = 'maintenance_mode';
  if v_maintenance then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'maintenance'
    );
  end if;

  select * into v_profile
    from public.profiles
   where id = p_billing_user_id;
  if v_profile.id is null or v_profile.suspended_at is not null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'account_unavailable'
    );
  end if;

  -- All reserve/commit/release paths use subscription -> reservation lock order.
  select * into v_subscription
    from public.subscriptions
   where user_id = p_billing_user_id
   order by created_at desc
   limit 1
   for update;
  if v_subscription.id is null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'subscription_inactive'
    );
  end if;

  perform private.refund_expired_chat_reservations(v_subscription.id);
  select * into v_subscription
    from public.subscriptions
   where id = v_subscription.id;

  select * into v_existing
    from public.chat_request_reservations
   where request_id = p_request_id;
  if v_existing.request_id is not null then
    if v_existing.organization_id <> p_organization_id
       or v_existing.billing_user_id <> p_billing_user_id
       or v_existing.surface <> p_surface then
      return pg_catalog.jsonb_build_object(
        'authorized', true, 'allowed', false, 'reason', 'invalid_request'
      );
    end if;
    if v_existing.status <> 'reserved'
       or v_existing.expires_at <= pg_catalog.clock_timestamp() then
      return pg_catalog.jsonb_build_object(
        'authorized', true, 'allowed', false, 'reason', 'request_finalized'
      );
    end if;
  end if;

  select * into v_plan from public.plans where id = v_subscription.plan_id;
  if v_plan.id is null
     or v_subscription.status = 'expired'
     or (v_subscription.status = 'trialing'
         and v_subscription.trial_ends_at is not null
         and v_subscription.trial_ends_at <= pg_catalog.clock_timestamp())
     or (v_subscription.status = 'active'
         and v_subscription.expires_at is not null
         and v_subscription.expires_at <= pg_catalog.clock_timestamp())
     or (v_subscription.status = 'past_due'
         and (v_subscription.grace_ends_at is null
              or v_subscription.grace_ends_at <= pg_catalog.clock_timestamp()))
     or (v_subscription.status = 'cancelled'
         and (v_subscription.expires_at is null
              or v_subscription.expires_at <= pg_catalog.clock_timestamp())) then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'subscription_inactive'
    );
  end if;

  if v_subscription.billing_period_start is not null then
    v_period := pg_catalog.to_char(
      v_subscription.billing_period_start at time zone 'UTC', 'YYYY-MM'
    );
  end if;

  select * into v_usage
    from public.usage_tracking
   where user_id = p_billing_user_id and period = v_period;

  select coalesce(pg_catalog.sum(message_cost), 0)::integer
    into v_reserved_messages
    from public.chat_request_reservations
   where subscription_id = v_subscription.id
     and period = v_period
     and status = 'reserved'
     and expires_at > pg_catalog.clock_timestamp();

  if v_existing.request_id is null
     and coalesce(v_usage.messages_used, 0) + v_reserved_messages + 1
         > v_plan.max_messages then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'message_limit'
    );
  end if;
  if v_existing.request_id is null and v_subscription.credits_remaining < 1 then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'credits'
    );
  end if;

  v_billing_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_started_at
  ))::numeric, 3);
  v_model_started_at := pg_catalog.clock_timestamp();

  select coalesce(
           ws.chat_model,
           (select ss.value #>> '{}' from public.system_settings ss
             where ss.key = 'default_ai_model'),
           'gemini-3.5-flash-lite'
         ),
         coalesce(o.knowledge_revision, 1)
    into v_model, v_knowledge_revision
    from public.organizations o
    left join public.widget_settings ws on ws.organization_id = o.id
   where o.id = p_organization_id;

  if v_plan.allow_custom_api and not v_plan.allow_managed_api then
    select encrypted_key, chat_model
      into v_key, v_user_model
      from public.user_api_keys
     where user_id = p_billing_user_id
       and provider = 'gemini'
       and active = true
       and validation_status = 'valid'
     limit 1;
    v_model := coalesce(v_user_model, v_model);
  else
    select encrypted_key
      into v_key
      from public.provider_configs
     where provider = 'gemini'
       and active = true
       and validation_status = 'valid'
     limit 1;
  end if;
  if v_key is null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'provider_unavailable'
    );
  end if;
  v_model_key_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_model_started_at
  ))::numeric, 3);

  if v_existing.request_id is null then
    update public.subscriptions
       set credits_remaining = credits_remaining - 1,
           updated_at = pg_catalog.clock_timestamp()
     where id = v_subscription.id and credits_remaining >= 1
    returning * into v_subscription;
    if not found then
      return pg_catalog.jsonb_build_object(
        'authorized', true, 'allowed', false, 'reason', 'credits'
      );
    end if;

    begin
      insert into public.chat_request_reservations (
        request_id, organization_id, billing_user_id, subscription_id,
        visitor_id, session_id, surface, period, widget_key_version, expires_at
      ) values (
        p_request_id, p_organization_id, p_billing_user_id, v_subscription.id,
        p_visitor_id, p_session_id, p_surface, v_period, p_widget_key_version,
        pg_catalog.clock_timestamp()
          + pg_catalog.make_interval(secs => greatest(
              30, least(p_reservation_ttl_seconds, 900)
            ))
      );
    exception when unique_violation then
      update public.subscriptions
         set credits_remaining = credits_remaining + 1,
             updated_at = pg_catalog.clock_timestamp()
       where id = v_subscription.id;
      return pg_catalog.jsonb_build_object(
        'authorized', true,
        'allowed', false,
        'reason', 'session_in_flight',
        'retryAfterSeconds', 1
      );
    end;
  end if;

  return pg_catalog.jsonb_build_object(
    'authorized', true,
    'allowed', true,
    'requestId', p_request_id,
    'reservationId', p_request_id,
    'reservationStatus',
      case when v_existing.request_id is null then 'created' else 'existing' end,
    'billingUserId', p_billing_user_id,
    'period', v_period,
    'chatModel', v_model,
    'encryptedGeminiKey', v_key,
    'knowledgeRevision', v_knowledge_revision,
    'conversationState', coalesce(p_conversation_state, '{}'::jsonb),
    'widgetKeyVersion', p_widget_key_version,
    'timings', pg_catalog.jsonb_build_object(
      'billing', v_billing_ms,
      'modelKey', v_model_key_ms
    )
  );
end;
$$;

drop function if exists public.prepare_widget_chat(uuid, text, uuid, integer);
drop function if exists public.prepare_widget_chat(uuid, text, integer);

create function public.prepare_widget_chat(
  p_request_id uuid,
  p_organization_id uuid,
  p_widget_key text,
  p_origin text,
  p_widget_key_version integer,
  p_visitor_id uuid,
  p_session_id uuid,
  p_ip_hash text,
  p_session_hash text,
  p_org_limit integer,
  p_ip_limit integer,
  p_session_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_current_key_version integer;
  v_approved_origins text[] := '{}'::text[];
  v_rate jsonb;
  v_state jsonb;
  v_result jsonb;
  v_started_at timestamptz := pg_catalog.clock_timestamp();
  v_stage_at timestamptz := pg_catalog.clock_timestamp();
  v_authorization_ms numeric := 0;
  v_rate_limit_ms numeric := 0;
  v_state_ms numeric := 0;
begin
  if p_request_id is null
     or p_organization_id is null
     or p_widget_key is null
     or p_org_limit is null or p_ip_limit is null or p_session_limit is null
     or p_org_limit <= 0 or p_ip_limit <= 0 or p_session_limit <= 0
     or pg_catalog.length(coalesce(pg_catalog.btrim(p_ip_hash), '')) < 16
     or pg_catalog.length(coalesce(pg_catalog.btrim(p_ip_hash), '')) > 128 then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'invalid_request'
    );
  end if;

  select o.widget_key_version, coalesce(ws.approved_origins, '{}'::text[])
    into v_current_key_version, v_approved_origins
    from public.organizations o
    left join public.widget_settings ws on ws.organization_id = o.id
   where o.id = p_organization_id
     and o.widget_key = p_widget_key
     and o.widget_key is not null;
  if v_current_key_version is null then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'invalid_widget'
    );
  end if;
  if not private.widget_origin_allowed(p_origin, v_approved_origins) then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'origin_not_allowed'
    );
  end if;

  if p_visitor_id is null and p_session_id is null then
    if p_widget_key_version is not null
       and p_widget_key_version <> v_current_key_version then
      return pg_catalog.jsonb_build_object(
        'authorized', false, 'allowed', false, 'reason', 'stale_session'
      );
    end if;
  elsif p_visitor_id is null or p_session_id is null
        or p_widget_key_version is null
        or p_widget_key_version <> v_current_key_version
        or pg_catalog.length(coalesce(pg_catalog.btrim(p_session_hash), '')) < 16
        or pg_catalog.length(coalesce(pg_catalog.btrim(p_session_hash), '')) > 128
        or not exists (
          select 1
            from public.widget_visitors wv
            join public.widget_sessions ws on ws.visitor_id = wv.id
           where wv.id = p_visitor_id
             and wv.organization_id = p_organization_id
             and ws.id = p_session_id
             and ws.organization_id = p_organization_id
        ) then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'invalid_session'
    );
  end if;

  v_authorization_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_started_at
  ))::numeric, 3);
  v_stage_at := pg_catalog.clock_timestamp();

  -- Layered abuse limits use only server-generated hashes, never raw IP data.
  v_rate := public.increment_rate_limit_bucket(
    'org:' || p_organization_id::text || ':chat:1m', 60, p_org_limit
  );
  if coalesce((v_rate->>'allowed')::boolean, true) is false then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'rate_limit_org',
      'retryAfterSeconds', coalesce(
        (v_rate->>'retry_after_seconds')::integer, 60
      )
    );
  end if;

  v_rate := public.increment_rate_limit_bucket(
    'org:' || p_organization_id::text || ':ip:' || p_ip_hash, 60, p_ip_limit
  );
  if coalesce((v_rate->>'allowed')::boolean, true) is false then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'rate_limit_ip',
      'retryAfterSeconds', coalesce(
        (v_rate->>'retry_after_seconds')::integer, 60
      )
    );
  end if;

  if p_session_id is not null then
    v_rate := public.increment_rate_limit_bucket(
      'org:' || p_organization_id::text || ':session:' || p_session_hash,
      60,
      p_session_limit
    );
    if coalesce((v_rate->>'allowed')::boolean, true) is false then
      return pg_catalog.jsonb_build_object(
        'authorized', true, 'allowed', false, 'reason', 'rate_limit_session',
        'retryAfterSeconds', coalesce(
          (v_rate->>'retry_after_seconds')::integer, 60
        )
      );
    end if;
  end if;

  v_rate_limit_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_stage_at
  ))::numeric, 3);
  v_stage_at := pg_catalog.clock_timestamp();

  select om.user_id into v_owner
    from public.organization_members om
   where om.organization_id = p_organization_id and om.role = 'owner'
   order by om.created_at asc
   limit 1;
  if v_owner is null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'account_unavailable'
    );
  end if;

  if p_visitor_id is not null then
    select pg_catalog.jsonb_build_object(
      'visitorId', p_visitor_id,
      'profile', pg_catalog.jsonb_build_object(
        'name', vp.name,
        'email', vp.email,
        'phone', vp.phone,
        'phoneE164', vp.phone_e164,
        'company', vp.company,
        'team_size', vp.team_size,
        'budget', vp.budget,
        'timeline', vp.timeline,
        'use_case', vp.use_case,
        'current_solution', vp.current_solution,
        'profile_completeness', vp.profile_completeness
      ),
      'pendingIntent', vp.pending_intent,
      'conversationLanguage', vp.conversation_language,
      'conversationStage', vp.conversation_stage,
      'qualificationIgnoredCount', coalesce(vp.qualification_ignored_count, 0)
    ) into v_state
    from public.visitor_profiles vp
   where vp.organization_id = p_organization_id
     and vp.visitor_id = p_visitor_id;
  end if;
  if v_state is null then
    v_state := pg_catalog.jsonb_build_object(
      'visitorId', p_visitor_id,
      'profile', null,
      'pendingIntent', null,
      'conversationLanguage', null,
      'conversationStage', null,
      'qualificationIgnoredCount', 0
    );
  end if;

  v_state_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_stage_at
  ))::numeric, 3);
  v_result := private.reserve_chat_request(
    p_request_id,
    p_organization_id,
    v_owner,
    p_visitor_id,
    p_session_id,
    'widget',
    v_current_key_version,
    300,
    v_state
  );
  if coalesce((v_result->>'allowed')::boolean, false) then
    v_result := pg_catalog.jsonb_set(
      v_result,
      '{timings}',
      coalesce(v_result->'timings', '{}'::jsonb)
        || pg_catalog.jsonb_build_object(
          'authorization', v_authorization_ms,
          'rateLimit', v_rate_limit_ms,
          'state', v_state_ms,
          'total', pg_catalog.round((1000 * extract(
            epoch from pg_catalog.clock_timestamp() - v_started_at
          ))::numeric, 3)
        ),
      true
    );
  end if;
  return v_result;
end;
$$;

revoke all on function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) to service_role;

create or replace function public.prepare_dashboard_chat(
  p_request_id uuid,
  p_organization_id uuid,
  p_authenticated_user_id uuid,
  p_reservation_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_widget_key_version integer;
  v_result jsonb;
  v_started_at timestamptz := pg_catalog.clock_timestamp();
  v_authorization_ms numeric := 0;
begin
  if p_authenticated_user_id is null
     or not exists (
       select 1 from public.organization_members om
        where om.organization_id = p_organization_id
          and om.user_id = p_authenticated_user_id
     ) then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'not_member'
    );
  end if;

  select o.widget_key_version into v_widget_key_version
    from public.organizations o where o.id = p_organization_id;
  select om.user_id into v_owner
    from public.organization_members om
   where om.organization_id = p_organization_id and om.role = 'owner'
   order by om.created_at asc
   limit 1;
  if v_owner is null or v_widget_key_version is null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'account_unavailable'
    );
  end if;

  v_authorization_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_started_at
  ))::numeric, 3);
  v_result := private.reserve_chat_request(
    p_request_id,
    p_organization_id,
    v_owner,
    null,
    null,
    'dashboard',
    v_widget_key_version,
    p_reservation_ttl_seconds,
    '{}'::jsonb
  );
  if coalesce((v_result->>'allowed')::boolean, false) then
    v_result := pg_catalog.jsonb_set(
      v_result,
      '{timings}',
      coalesce(v_result->'timings', '{}'::jsonb)
        || pg_catalog.jsonb_build_object(
          'authorization', v_authorization_ms,
          'rateLimit', 0,
          'state', 0,
          'total', pg_catalog.round((1000 * extract(
            epoch from pg_catalog.clock_timestamp() - v_started_at
          ))::numeric, 3)
        ),
      true
    );
  end if;
  return v_result;
end;
$$;

revoke all on function public.prepare_dashboard_chat(uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.prepare_dashboard_chat(uuid, uuid, uuid, integer)
  to service_role;

create or replace function public.complete_chat_request(
  p_request_id uuid,
  p_state jsonb,
  p_postprocess jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription_id uuid;
  v_subscription public.subscriptions%rowtype;
  v_reservation public.chat_request_reservations%rowtype;
  v_result public.chat_request_results%rowtype;
  v_profile jsonb := coalesce(
    nullif(p_state->'profile', 'null'::jsonb), '{}'::jsonb
  );
  v_ignored_count integer := 0;
  v_usage_event_id uuid;
  v_queue_message_id bigint;
  v_result_payload jsonb := '{}'::jsonb;
  v_postprocess_payload jsonb := '{}'::jsonb;
begin
  if p_request_id is null
     or pg_catalog.jsonb_typeof(coalesce(p_state, '{}'::jsonb)) <> 'object'
     or pg_catalog.jsonb_typeof(coalesce(p_postprocess, '{}'::jsonb)) <> 'object' then
    return pg_catalog.jsonb_build_object('completed', false, 'idempotent', false);
  end if;

  select subscription_id into v_subscription_id
    from public.chat_request_reservations
   where request_id = p_request_id;
  if v_subscription_id is null then
    return pg_catalog.jsonb_build_object('completed', false, 'idempotent', false);
  end if;

  select * into v_subscription
    from public.subscriptions
   where id = v_subscription_id
   for update;
  select * into v_reservation
    from public.chat_request_reservations
   where request_id = p_request_id
   for update;

  if v_reservation.status = 'completed' then
    select * into v_result from public.chat_request_results
     where request_id = p_request_id;
    return pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
      'completed', true,
      'idempotent', true,
      'queueMessageId', v_result.queue_message_id,
      'usageEventId', p_request_id
    ));
  end if;
  if v_reservation.status in ('released', 'expired') then
    return pg_catalog.jsonb_build_object('completed', false, 'idempotent', true);
  end if;
  if v_reservation.expires_at <= pg_catalog.clock_timestamp() then
    update public.chat_request_reservations
       set status = 'expired',
           released_at = pg_catalog.clock_timestamp(),
           release_reason = 'reservation_expired',
           updated_at = pg_catalog.clock_timestamp()
     where request_id = p_request_id;
    update public.subscriptions
       set credits_remaining = credits_remaining + v_reservation.credit_cost,
           updated_at = pg_catalog.clock_timestamp()
     where id = v_reservation.subscription_id;
    return pg_catalog.jsonb_build_object('completed', false, 'idempotent', false);
  end if;

  if v_reservation.visitor_id is not null then
    if p_state->>'visitorId' is null
       or (p_state->>'visitorId')::uuid <> v_reservation.visitor_id then
      raise exception using errcode = '22023', message = 'invalid_state_owner';
    end if;
    if (p_state->>'qualificationIgnoredCount') ~ '^[0-9]+$' then
      v_ignored_count := least(
        (p_state->>'qualificationIgnoredCount')::integer, 1000000
      );
    end if;

    insert into public.visitor_profiles (
      organization_id, visitor_id, name, email, phone, phone_e164, company,
      team_size, budget, timeline, use_case, current_solution,
      profile_completeness, pending_intent, conversation_language,
      conversation_stage, qualification_ignored_count, updated_at
    ) values (
      v_reservation.organization_id,
      v_reservation.visitor_id,
      nullif(pg_catalog.btrim(v_profile->>'name'), ''),
      nullif(pg_catalog.btrim(v_profile->>'email'), ''),
      nullif(pg_catalog.btrim(v_profile->>'phone'), ''),
      nullif(pg_catalog.btrim(v_profile->>'phoneE164'), ''),
      nullif(pg_catalog.btrim(v_profile->>'company'), ''),
      nullif(pg_catalog.btrim(v_profile->>'team_size'), ''),
      nullif(pg_catalog.btrim(v_profile->>'budget'), ''),
      nullif(pg_catalog.btrim(v_profile->>'timeline'), ''),
      nullif(pg_catalog.btrim(v_profile->>'use_case'), ''),
      nullif(pg_catalog.btrim(v_profile->>'current_solution'), ''),
      case when (v_profile->>'profile_completeness') ~ '^[0-9]+$'
        then least((v_profile->>'profile_completeness')::integer, 100)
        else 0 end,
      nullif(p_state->'pendingIntent', 'null'::jsonb),
      nullif(pg_catalog.btrim(p_state->>'conversationLanguage'), ''),
      nullif(pg_catalog.btrim(p_state->>'conversationStage'), ''),
      v_ignored_count,
      pg_catalog.clock_timestamp()
    )
    on conflict (organization_id, visitor_id) do update set
      name = coalesce(excluded.name, public.visitor_profiles.name),
      email = coalesce(excluded.email, public.visitor_profiles.email),
      phone = coalesce(excluded.phone, public.visitor_profiles.phone),
      phone_e164 = coalesce(excluded.phone_e164, public.visitor_profiles.phone_e164),
      company = coalesce(excluded.company, public.visitor_profiles.company),
      team_size = coalesce(excluded.team_size, public.visitor_profiles.team_size),
      budget = coalesce(excluded.budget, public.visitor_profiles.budget),
      timeline = coalesce(excluded.timeline, public.visitor_profiles.timeline),
      use_case = coalesce(excluded.use_case, public.visitor_profiles.use_case),
      current_solution = coalesce(
        excluded.current_solution, public.visitor_profiles.current_solution
      ),
      profile_completeness = greatest(
        public.visitor_profiles.profile_completeness,
        excluded.profile_completeness
      ),
      pending_intent = excluded.pending_intent,
      conversation_language = coalesce(
        excluded.conversation_language, public.visitor_profiles.conversation_language
      ),
      conversation_stage = coalesce(
        excluded.conversation_stage, public.visitor_profiles.conversation_stage
      ),
      qualification_ignored_count = excluded.qualification_ignored_count,
      updated_at = pg_catalog.clock_timestamp();
  end if;

  insert into public.chat_usage_events (
    request_id, organization_id, user_id, period, credit_cost
  ) values (
    p_request_id,
    v_reservation.organization_id,
    v_reservation.billing_user_id,
    v_reservation.period,
    v_reservation.credit_cost
  )
  on conflict (request_id) do nothing
  returning request_id into v_usage_event_id;
  if v_usage_event_id is null then
    raise exception using errcode = '23505', message = 'usage_event_conflict';
  end if;

  insert into public.usage_tracking (
    user_id, period, messages_used, credits_used
  ) values (
    v_reservation.billing_user_id,
    v_reservation.period,
    v_reservation.message_cost,
    v_reservation.credit_cost
  )
  on conflict (user_id, period) do update set
    messages_used = public.usage_tracking.messages_used + excluded.messages_used,
    credits_used = public.usage_tracking.credits_used + excluded.credits_used,
    updated_at = pg_catalog.clock_timestamp();

  insert into public.credit_transactions (
    user_id, amount, balance_after, reason, organization_id, metadata
  ) values (
    v_reservation.billing_user_id,
    -v_reservation.credit_cost,
    v_subscription.credits_remaining,
    'send_message',
    v_reservation.organization_id,
    pg_catalog.jsonb_build_object(
      'requestId', p_request_id,
      'reservation', true
    )
  );

  v_result_payload := coalesce(
    p_postprocess->'resultPayload', p_postprocess->'result', '{}'::jsonb
  );
  v_postprocess_payload := p_postprocess - 'resultPayload' - 'result';

  insert into public.chat_request_results (
    request_id, organization_id, visitor_id, session_id,
    result_payload, postprocess_payload
  ) values (
    p_request_id,
    v_reservation.organization_id,
    v_reservation.visitor_id,
    v_reservation.session_id,
    v_result_payload,
    v_postprocess_payload
  );

  select pgmq.send(
    'chat_postprocess',
    pg_catalog.jsonb_build_object(
      'requestId', p_request_id,
      'organizationId', v_reservation.organization_id
    ),
    0
  ) into v_queue_message_id;

  update public.chat_request_results
     set queue_message_id = v_queue_message_id,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = p_request_id;
  update public.chat_request_reservations
     set status = 'completed',
         completed_at = pg_catalog.clock_timestamp(),
         updated_at = pg_catalog.clock_timestamp()
   where request_id = p_request_id;

  return pg_catalog.jsonb_build_object(
    'completed', true,
    'idempotent', false,
    'queueMessageId', v_queue_message_id,
    'usageEventId', v_usage_event_id
  );
end;
$$;

revoke all on function public.complete_chat_request(uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.complete_chat_request(uuid, jsonb, jsonb)
  to service_role;

create or replace function public.release_chat_request(
  p_request_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription_id uuid;
  v_reservation public.chat_request_reservations%rowtype;
begin
  select subscription_id into v_subscription_id
    from public.chat_request_reservations
   where request_id = p_request_id;
  if v_subscription_id is null then
    return pg_catalog.jsonb_build_object('released', false, 'idempotent', false);
  end if;

  perform 1 from public.subscriptions
   where id = v_subscription_id for update;
  select * into v_reservation
    from public.chat_request_reservations
   where request_id = p_request_id for update;

  if v_reservation.status = 'released' or v_reservation.status = 'expired' then
    return pg_catalog.jsonb_build_object('released', true, 'idempotent', true);
  end if;
  if v_reservation.status = 'completed' then
    return pg_catalog.jsonb_build_object('released', false, 'idempotent', true);
  end if;

  update public.chat_request_reservations
     set status = case
           when expires_at <= pg_catalog.clock_timestamp() then 'expired'
           else 'released'
         end,
         released_at = pg_catalog.clock_timestamp(),
         release_reason = pg_catalog.left(
           coalesce(nullif(pg_catalog.btrim(p_reason), ''), 'released'),
           120
         ),
         updated_at = pg_catalog.clock_timestamp()
   where request_id = p_request_id;
  update public.subscriptions
     set credits_remaining = credits_remaining + v_reservation.credit_cost,
         updated_at = pg_catalog.clock_timestamp()
   where id = v_subscription_id;

  return pg_catalog.jsonb_build_object('released', true, 'idempotent', false);
end;
$$;

revoke all on function public.release_chat_request(uuid, text)
  from public, anon, authenticated;
grant execute on function public.release_chat_request(uuid, text)
  to service_role;

-- The old billing RPC bypasses reservations; remove all execution grants.
revoke all on function public.record_chat_usage(uuid, uuid, uuid, text, numeric)
  from public, anon, authenticated, service_role;

create or replace function public.claim_chat_postprocess(
  p_visibility_timeout_seconds integer default 120
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg_id bigint;
  v_read_count integer;
  v_message jsonb;
  v_request_id uuid;
  v_result public.chat_request_results%rowtype;
begin
  select q.msg_id, q.read_ct, q.message
    into v_msg_id, v_read_count, v_message
    from pgmq.read(
      'chat_postprocess',
      greatest(30, least(p_visibility_timeout_seconds, 3600)),
      1
    ) q
   limit 1;
  if v_msg_id is null then
    return null;
  end if;

  begin
    v_request_id := (v_message->>'requestId')::uuid;
  exception when others then
    perform pgmq.archive('chat_postprocess', v_msg_id);
    return null;
  end;

  select * into v_result
    from public.chat_request_results
   where request_id = v_request_id;
  if v_result.request_id is null or v_result.postprocess_completed_at is not null then
    perform pgmq.archive('chat_postprocess', v_msg_id);
    return null;
  end if;

  return pg_catalog.jsonb_build_object(
    'msgId', v_msg_id,
    'requestId', v_request_id,
    'payload', v_result.postprocess_payload,
    'result', v_result.result_payload,
    'postprocessState', v_result.postprocess_state,
    'attempts', v_result.postprocess_attempts,
    'errorClass', v_result.postprocess_last_error_class,
    'availableAt', v_result.postprocess_available_at,
    'readCount', v_read_count
  );
end;
$$;

revoke all on function public.claim_chat_postprocess(integer)
  from public, anon, authenticated;
grant execute on function public.claim_chat_postprocess(integer) to service_role;

create or replace function public.ack_chat_postprocess(p_msg_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_completed_at timestamptz;
  v_archived boolean := false;
begin
  select request_id, postprocess_completed_at
    into v_request_id, v_completed_at
    from public.chat_request_results
   where queue_message_id = p_msg_id
   for update;
  if v_request_id is null then
    return pg_catalog.jsonb_build_object('acked', false, 'idempotent', false);
  end if;
  if v_completed_at is not null then
    return pg_catalog.jsonb_build_object('acked', true, 'idempotent', true);
  end if;

  select pgmq.archive('chat_postprocess', p_msg_id) into v_archived;
  if not coalesce(v_archived, false) then
    return pg_catalog.jsonb_build_object('acked', false, 'idempotent', false);
  end if;
  update public.chat_request_results
     set postprocess_completed_at = pg_catalog.clock_timestamp(),
         postprocess_last_error_class = null,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = v_request_id;
  return pg_catalog.jsonb_build_object('acked', true, 'idempotent', false);
end;
$$;

revoke all on function public.ack_chat_postprocess(bigint)
  from public, anon, authenticated;
grant execute on function public.ack_chat_postprocess(bigint) to service_role;

create or replace function public.fail_chat_postprocess(
  p_msg_id bigint,
  p_error_class text,
  p_retry_delay_seconds integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_completed_at timestamptz;
  v_delay integer := greatest(
    1, least(p_retry_delay_seconds, 3600)
  );
  v_retry_at timestamptz;
  v_changed boolean := false;
begin
  select request_id, postprocess_completed_at
    into v_request_id, v_completed_at
    from public.chat_request_results
   where queue_message_id = p_msg_id
   for update;
  if v_request_id is null then
    return pg_catalog.jsonb_build_object('failed', false, 'idempotent', false);
  end if;
  if v_completed_at is not null then
    return pg_catalog.jsonb_build_object('failed', false, 'idempotent', true);
  end if;

  update pgmq.q_chat_postprocess
     set vt = pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => v_delay)
   where msg_id = p_msg_id;
  v_changed := found;
  if not coalesce(v_changed, false) then
    return pg_catalog.jsonb_build_object('failed', false, 'idempotent', false);
  end if;
  v_retry_at := pg_catalog.clock_timestamp()
    + pg_catalog.make_interval(secs => v_delay);
  update public.chat_request_results
     set postprocess_attempts = postprocess_attempts + 1,
         postprocess_last_error_class = pg_catalog.left(
           coalesce(
             nullif(pg_catalog.btrim(p_error_class), ''),
             'postprocess_error'
           ),
           120
         ),
         postprocess_available_at = v_retry_at,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = v_request_id;
  return pg_catalog.jsonb_build_object(
    'failed', true,
    'idempotent', false,
    'retryAt', v_retry_at
  );
end;
$$;

revoke all on function public.fail_chat_postprocess(bigint, text, integer)
  from public, anon, authenticated;
grant execute on function public.fail_chat_postprocess(bigint, text, integer)
  to service_role;

create or replace function public.mark_chat_postprocess_stage(
  p_request_id uuid,
  p_stage text,
  p_success boolean,
  p_error_class text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result public.chat_request_results%rowtype;
  v_existing jsonb;
  v_state jsonb;
  v_stage_attempts integer := 1;
begin
  if p_stage not in ('history', 'cache', 'retrieval', 'qualification') then
    raise exception using errcode = '22023', message = 'invalid_postprocess_stage';
  end if;

  select * into v_result
    from public.chat_request_results
   where request_id = p_request_id
   for update;
  if v_result.request_id is null then
    return pg_catalog.jsonb_build_object('updated', false, 'idempotent', false);
  end if;

  v_existing := coalesce(
    v_result.postprocess_state->p_stage, '{}'::jsonb
  );
  if v_existing->>'status' = 'completed' then
    return pg_catalog.jsonb_build_object(
      'updated', true,
      'idempotent', true,
      'postprocessState', v_result.postprocess_state
    );
  end if;
  if (v_existing->>'attempts') ~ '^[0-9]+$' then
    v_stage_attempts := (v_existing->>'attempts')::integer + 1;
  end if;

  v_state := pg_catalog.jsonb_set(
    v_result.postprocess_state,
    array[p_stage],
    pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
      'status', case when p_success then 'completed' else 'failed' end,
      'attempts', v_stage_attempts,
      'errorClass', case when p_success then null else pg_catalog.left(
        coalesce(
          nullif(pg_catalog.btrim(p_error_class), ''),
          'stage_error'
        ),
        120
      ) end,
      'updatedAt', pg_catalog.clock_timestamp()
    )),
    true
  );

  update public.chat_request_results
     set postprocess_state = v_state,
         postprocess_last_error_class = case when p_success then postprocess_last_error_class
           else pg_catalog.left(coalesce(p_error_class, 'stage_error'), 120) end,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = p_request_id;

  return pg_catalog.jsonb_build_object(
    'updated', true,
    'idempotent', false,
    'postprocessState', v_state
  );
end;
$$;

revoke all on function public.mark_chat_postprocess_stage(uuid, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.mark_chat_postprocess_stage(uuid, text, boolean, text)
  to service_role;

-- Harden privileged legacy helpers used by the new pipeline.
alter function public.increment_rate_limit_bucket(text, integer, integer)
  set search_path = '';
alter function public.cleanup_rate_limit_buckets(integer)
  set search_path = '';
alter function public.bump_knowledge_revision(uuid)
  set search_path = '';
alter function public.record_chat_usage(uuid, uuid, uuid, text, numeric)
  set search_path = '';

-- Private helpers are callable only by their owner through the public
-- SECURITY DEFINER entry points (or by their trigger).
revoke all on function private.enforce_widget_key_version()
  from public, anon, authenticated, service_role;
revoke all on function private.normalized_exact_origin(text)
  from public, anon, authenticated, service_role;
revoke all on function private.widget_origin_allowed(text, text[])
  from public, anon, authenticated, service_role;
revoke all on function private.widget_origin_patterns_valid(text[])
  from public, anon, authenticated, service_role;
revoke all on function private.refund_expired_chat_reservations(uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.refund_expired_session_reservations(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.reserve_chat_request(
  uuid, uuid, uuid, uuid, uuid, text, integer, integer, jsonb
) from public, anon, authenticated, service_role;

-- CHECK constraints execute this pure validator for authenticated settings
-- writes; lack of USAGE on schema private prevents direct API invocation.
grant execute on function private.widget_origin_patterns_valid(text[])
  to authenticated, service_role;
