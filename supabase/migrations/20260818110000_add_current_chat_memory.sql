-- Private, bounded current-chat memory. This is deliberately separate from
-- visitor_profiles: ordinary turns expire with the active chat, while explicit
-- lead fields and contact preferences remain visitor state.

alter table public.visitor_profiles
  add column if not exists contact_preferences jsonb not null default
    '{"email":"unknown","phone":"unknown","whatsapp":"unknown","noContact":false}'::jsonb,
  add constraint visitor_profiles_contact_preferences_valid check (
    jsonb_typeof(contact_preferences) = 'object'
    and coalesce(contact_preferences->>'email', 'unknown') in ('unknown', 'allowed', 'declined')
    and coalesce(contact_preferences->>'phone', 'unknown') in ('unknown', 'allowed', 'declined')
    and coalesce(contact_preferences->>'whatsapp', 'unknown') in ('unknown', 'allowed', 'declined')
    and coalesce(jsonb_typeof(contact_preferences->'noContact'), 'boolean') = 'boolean'
  );

create table if not exists public.dashboard_chat_sessions (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  last_active_at timestamptz not null default pg_catalog.clock_timestamp(),
  expires_at timestamptz not null default pg_catalog.clock_timestamp() + interval '2 hours'
);

create index if not exists dashboard_chat_sessions_expiry_idx
  on public.dashboard_chat_sessions (expires_at);

create table if not exists public.chat_session_memory (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  widget_session_id uuid references public.widget_sessions(id) on delete cascade,
  visitor_id uuid references public.widget_visitors(id) on delete cascade,
  dashboard_session_id uuid references public.dashboard_chat_sessions(id) on delete cascade,
  dashboard_user_id uuid references public.profiles(id) on delete cascade,
  turns jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  updated_at timestamptz not null default pg_catalog.clock_timestamp(),
  expires_at timestamptz not null default pg_catalog.clock_timestamp() + interval '2 hours',
  constraint chat_session_memory_owner_valid check (
    (widget_session_id is not null and visitor_id is not null and dashboard_session_id is null and dashboard_user_id is null)
    or
    (widget_session_id is null and visitor_id is null and dashboard_session_id is not null and dashboard_user_id is not null)
  ),
  constraint chat_session_memory_turns_array check (jsonb_typeof(turns) = 'array')
);

create unique index if not exists chat_session_memory_widget_session_unique
  on public.chat_session_memory (organization_id, widget_session_id)
  where widget_session_id is not null;
create unique index if not exists chat_session_memory_dashboard_session_unique
  on public.chat_session_memory (organization_id, dashboard_session_id)
  where dashboard_session_id is not null;
create index if not exists chat_session_memory_expiry_idx
  on public.chat_session_memory (expires_at);

alter table public.dashboard_chat_sessions enable row level security;
alter table public.chat_session_memory enable row level security;
revoke all on public.dashboard_chat_sessions from public, anon, authenticated;
revoke all on public.chat_session_memory from public, anon, authenticated;

alter table public.chat_request_reservations
  add column if not exists dashboard_session_id uuid references public.dashboard_chat_sessions(id) on delete set null;
create index if not exists chat_request_reservations_dashboard_session_idx
  on public.chat_request_reservations (dashboard_session_id)
  where dashboard_session_id is not null;

create or replace function private.default_contact_preferences()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{"email":"unknown","phone":"unknown","whatsapp":"unknown","noContact":false}'::jsonb;
$$;

create or replace function private.normalized_contact_preferences(p_value jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'email', case when coalesce(p_value->>'email', 'unknown') in ('allowed', 'declined') then p_value->>'email' else 'unknown' end,
    'phone', case when coalesce(p_value->>'phone', 'unknown') in ('allowed', 'declined') then p_value->>'phone' else 'unknown' end,
    'whatsapp', case when coalesce(p_value->>'whatsapp', 'unknown') in ('allowed', 'declined') then p_value->>'whatsapp' else 'unknown' end,
    'noContact', case when p_value->>'noContact' = 'true' then true else false end
  );
$$;

create or replace function private.empty_conversation_memory()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('turns', '[]'::jsonb);
$$;

create or replace function private.load_widget_conversation_memory(
  p_organization_id uuid,
  p_visitor_id uuid,
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_memory public.chat_session_memory%rowtype;
begin
  if p_visitor_id is null or p_session_id is null then
    return private.empty_conversation_memory();
  end if;
  delete from public.chat_session_memory
   where organization_id = p_organization_id
     and widget_session_id = p_session_id
     and expires_at <= pg_catalog.clock_timestamp();
  select * into v_memory
    from public.chat_session_memory
   where organization_id = p_organization_id
     and widget_session_id = p_session_id
     and visitor_id = p_visitor_id
     and expires_at > pg_catalog.clock_timestamp();
  if v_memory.id is null then
    return private.empty_conversation_memory();
  end if;
  return pg_catalog.jsonb_build_object(
    'turns', v_memory.turns,
    'expiresAt', v_memory.expires_at
  );
end;
$$;

create or replace function private.ensure_dashboard_chat_session(
  p_organization_id uuid,
  p_user_id uuid,
  p_dashboard_session_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_organization_id is null or p_user_id is null or p_dashboard_session_id is null then
    return false;
  end if;
  insert into public.dashboard_chat_sessions (
    id, organization_id, user_id, last_active_at, expires_at
  ) values (
    p_dashboard_session_id, p_organization_id, p_user_id,
    pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + interval '2 hours'
  )
  on conflict (id) do update set
    last_active_at = pg_catalog.clock_timestamp(),
    expires_at = pg_catalog.clock_timestamp() + interval '2 hours'
  where public.dashboard_chat_sessions.organization_id = p_organization_id
    and public.dashboard_chat_sessions.user_id = p_user_id
  returning id into v_id;
  return v_id is not null;
end;
$$;

create or replace function private.load_dashboard_conversation_memory(
  p_organization_id uuid,
  p_user_id uuid,
  p_dashboard_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_memory public.chat_session_memory%rowtype;
begin
  if p_dashboard_session_id is null then
    return private.empty_conversation_memory();
  end if;
  delete from public.chat_session_memory
   where organization_id = p_organization_id
     and dashboard_session_id = p_dashboard_session_id
     and expires_at <= pg_catalog.clock_timestamp();
  select * into v_memory
    from public.chat_session_memory
   where organization_id = p_organization_id
     and dashboard_session_id = p_dashboard_session_id
     and dashboard_user_id = p_user_id
     and expires_at > pg_catalog.clock_timestamp();
  if v_memory.id is null then
    return private.empty_conversation_memory();
  end if;
  return pg_catalog.jsonb_build_object(
    'turns', v_memory.turns,
    'expiresAt', v_memory.expires_at
  );
end;
$$;

-- Keep the established optimized widget preparation implementation intact and
-- wrap it with the memory/contact-state read. The wrapper is one RPC call.
alter function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) rename to prepare_widget_chat_base;
alter function public.prepare_widget_chat_base(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) set schema private;

create or replace function public.prepare_widget_chat(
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
  v_result jsonb;
  v_state jsonb;
  v_preference jsonb := private.default_contact_preferences();
begin
  v_result := private.prepare_widget_chat_base(
    p_request_id, p_organization_id, p_widget_key, p_origin, p_widget_key_version,
    p_visitor_id, p_session_id, p_ip_hash, p_session_hash,
    p_org_limit, p_ip_limit, p_session_limit
  );
  if coalesce((v_result->>'authorized')::boolean, false) is false
     or coalesce((v_result->>'allowed')::boolean, false) is false then
    return v_result;
  end if;
  if p_visitor_id is not null then
    select private.normalized_contact_preferences(vp.contact_preferences)
      into v_preference
      from public.visitor_profiles vp
     where vp.organization_id = p_organization_id and vp.visitor_id = p_visitor_id;
  end if;
  v_state := jsonb_set(
    coalesce(v_result->'conversationState', '{}'::jsonb),
    '{contactPreference}', coalesce(v_preference, private.default_contact_preferences()), true
  );
  return jsonb_set(
    jsonb_set(v_result, '{conversationState}', v_state, true),
    '{conversationMemory}', private.load_widget_conversation_memory(
      p_organization_id, p_visitor_id, p_session_id
    ), true
  );
end;
$$;

revoke all on function private.prepare_widget_chat_base(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) from public, anon, authenticated, service_role;
revoke all on function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) to service_role;

-- Keep the four-argument dashboard preparation RPC for external API callers.
-- Dashboard UI calls this five-argument overload with its browser-tab key.
create or replace function public.prepare_dashboard_chat(
  p_request_id uuid,
  p_organization_id uuid,
  p_authenticated_user_id uuid,
  p_dashboard_session_id uuid,
  p_reservation_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.ensure_dashboard_chat_session(
    p_organization_id, p_authenticated_user_id, p_dashboard_session_id
  ) then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'invalid_dashboard_session'
    );
  end if;
  v_result := public.prepare_dashboard_chat(
    p_request_id, p_organization_id, p_authenticated_user_id, p_reservation_ttl_seconds
  );
  if coalesce((v_result->>'authorized')::boolean, false)
     and coalesce((v_result->>'allowed')::boolean, false) then
    update public.chat_request_reservations
       set dashboard_session_id = p_dashboard_session_id,
           updated_at = pg_catalog.clock_timestamp()
     where request_id = p_request_id
       and organization_id = p_organization_id
       and source = 'dashboard';
    v_result := jsonb_set(
      v_result,
      '{conversationMemory}',
      private.load_dashboard_conversation_memory(
        p_organization_id, p_authenticated_user_id, p_dashboard_session_id
      ),
      true
    );
  end if;
  return v_result;
end;
$$;

revoke all on function public.prepare_dashboard_chat(uuid, uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.prepare_dashboard_chat(uuid, uuid, uuid, uuid, integer)
  to service_role;

-- Extend the established atomic settlement transaction with contact preference
-- and a bounded memory append. Old callers may retain the 3-argument RPC.
alter function public.complete_chat_request(uuid, jsonb, jsonb)
  rename to complete_chat_request_base;
alter function public.complete_chat_request_base(uuid, jsonb, jsonb) set schema private;

create or replace function private.append_chat_session_memory(
  p_request_id uuid,
  p_memory jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.chat_request_reservations%rowtype;
  v_turns jsonb := '[]'::jsonb;
  v_incoming jsonb := coalesce(p_memory->'turns', '[]'::jsonb);
  v_combined jsonb;
  v_widget_session uuid;
  v_dashboard_session uuid;
  v_dashboard_user uuid;
begin
  if jsonb_typeof(v_incoming) <> 'array' then return; end if;
  select * into v_reservation from public.chat_request_reservations
   where request_id = p_request_id;
  if v_reservation.request_id is null then return; end if;

  if v_reservation.source = 'widget'
     and v_reservation.session_id is not null
     and v_reservation.visitor_id is not null then
    v_widget_session := v_reservation.session_id;
    select turns into v_turns from public.chat_session_memory
     where organization_id = v_reservation.organization_id
       and widget_session_id = v_widget_session
     for update;
    v_combined := coalesce(v_turns, '[]'::jsonb) || v_incoming;
    select coalesce(jsonb_agg(value order by ord), '[]'::jsonb) into v_combined
      from jsonb_array_elements(v_combined) with ordinality item(value, ord)
     where ord > greatest(jsonb_array_length(v_combined) - 8, 0);
    insert into public.chat_session_memory (
      organization_id, widget_session_id, visitor_id, turns, updated_at, expires_at
    ) values (
      v_reservation.organization_id, v_widget_session, v_reservation.visitor_id,
      v_combined, pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + interval '2 hours'
    ) on conflict (organization_id, widget_session_id) where widget_session_id is not null do update set
      turns = excluded.turns,
      updated_at = excluded.updated_at,
      expires_at = excluded.expires_at;
  elsif v_reservation.source = 'dashboard'
        and v_reservation.dashboard_session_id is not null then
    v_dashboard_session := v_reservation.dashboard_session_id;
    select user_id into v_dashboard_user from public.dashboard_chat_sessions
     where id = v_dashboard_session
       and organization_id = v_reservation.organization_id;
    if v_dashboard_user is null then return; end if;
    select turns into v_turns from public.chat_session_memory
     where organization_id = v_reservation.organization_id
       and dashboard_session_id = v_dashboard_session
     for update;
    v_combined := coalesce(v_turns, '[]'::jsonb) || v_incoming;
    select coalesce(jsonb_agg(value order by ord), '[]'::jsonb) into v_combined
      from jsonb_array_elements(v_combined) with ordinality item(value, ord)
     where ord > greatest(jsonb_array_length(v_combined) - 8, 0);
    insert into public.chat_session_memory (
      organization_id, dashboard_session_id, dashboard_user_id, turns, updated_at, expires_at
    ) values (
      v_reservation.organization_id, v_dashboard_session, v_dashboard_user,
      v_combined, pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + interval '2 hours'
    ) on conflict (organization_id, dashboard_session_id) where dashboard_session_id is not null do update set
      turns = excluded.turns,
      updated_at = excluded.updated_at,
      expires_at = excluded.expires_at;
  end if;
end;
$$;

create or replace function public.complete_chat_request(
  p_request_id uuid,
  p_state jsonb,
  p_postprocess jsonb,
  p_memory jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_reservation public.chat_request_reservations%rowtype;
  v_preference jsonb;
begin
  v_result := private.complete_chat_request_base(p_request_id, p_state, p_postprocess);
  if coalesce((v_result->>'completed')::boolean, false) is false
     or coalesce((v_result->>'idempotent')::boolean, false) then
    return v_result;
  end if;
  select * into v_reservation from public.chat_request_reservations
   where request_id = p_request_id;
  if v_reservation.visitor_id is not null then
    v_preference := private.normalized_contact_preferences(
      coalesce(p_state->'contactPreference', private.default_contact_preferences())
    );
    update public.visitor_profiles
       set contact_preferences = v_preference,
           updated_at = pg_catalog.clock_timestamp()
     where organization_id = v_reservation.organization_id
       and visitor_id = v_reservation.visitor_id;
  end if;
  perform private.append_chat_session_memory(p_request_id, p_memory);
  return v_result;
end;
$$;

create or replace function public.complete_chat_request(
  p_request_id uuid,
  p_state jsonb,
  p_postprocess jsonb
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.complete_chat_request(p_request_id, p_state, p_postprocess, private.empty_conversation_memory());
$$;

revoke all on function private.complete_chat_request_base(uuid, jsonb, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function private.append_chat_session_memory(uuid, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.complete_chat_request(uuid, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.complete_chat_request(uuid, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.complete_chat_request(uuid, jsonb, jsonb)
  to service_role;
grant execute on function public.complete_chat_request(uuid, jsonb, jsonb, jsonb)
  to service_role;

create or replace function private.purge_expired_chat_session_memory()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.chat_session_memory where expires_at <= pg_catalog.clock_timestamp();
  get diagnostics v_deleted = row_count;
  delete from public.dashboard_chat_sessions where expires_at <= pg_catalog.clock_timestamp();
  return v_deleted;
end;
$$;

do $$
begin
  if not exists (
    select 1 from cron.job where jobname = 'snapbot-chat-memory-expiry-daily'
  ) then
    perform cron.schedule(
      'snapbot-chat-memory-expiry-daily',
      '17 3 * * *',
      'select private.purge_expired_chat_session_memory();'
    );
  end if;
end;
$$;

revoke all on function private.purge_expired_chat_session_memory()
  from public, anon, authenticated, service_role;
