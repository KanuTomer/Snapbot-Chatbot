-- Organizations stand alone, part 1: the chat path (28 Oct 2026).
--
-- Until now every chat reserved a credit on the organization owner's
-- subscription and was refused when the owner was missing or suspended, the
-- subscription was inactive, or credits ran out. SnapBot no longer has
-- plans, so a chatbot now stops only for deliberate reasons:
-- maintenance mode and the per-widget spam limits. Cost is watched through
-- AI spend (ai_usage_events) instead.
--
-- These are new versions of the existing functions with the same signatures,
-- so they are safe to apply before the app deploy. For that window the chat
-- payload still carries `billingUserId` (the owner, when there is one),
-- because the running app requires it; the new app ignores it. The billing
-- tables themselves are dropped in a later migration.

-- Reservations no longer belong to a user or subscription.
alter table public.chat_request_reservations
  alter column billing_user_id drop not null,
  alter column subscription_id drop not null;

-- Expiry recovery now scans reservations directly instead of per subscription.
create index if not exists chat_request_reservations_reserved_expiry
  on public.chat_request_reservations (expires_at)
  where status = 'reserved';

-- True when the user is on the staff list and not disabled (Phase 3B).
create or replace function private.is_staff_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.staff s
      join auth.users u on lower(u.email) = s.email
     where u.id = p_user_id
       and s.disabled_at is null
  )
$$;

revoke all on function private.is_staff_user(uuid) from public, anon, authenticated;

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
set search_path = ''
as $$
declare
  v_existing public.chat_request_reservations%rowtype;
  v_model text;
  v_key text;
  v_period text := pg_catalog.to_char(
    pg_catalog.clock_timestamp() at time zone 'UTC', 'YYYY-MM'
  );
  v_knowledge_revision bigint := 1;
  v_maintenance boolean := false;
  v_compat_user uuid;
  v_started_at timestamptz := pg_catalog.clock_timestamp();
  v_model_started_at timestamptz;
  v_billing_ms numeric := 0;
  v_model_key_ms numeric := 0;
begin
  if p_request_id is null
     or p_organization_id is null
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

  select * into v_existing
    from public.chat_request_reservations
   where request_id = p_request_id;
  if v_existing.request_id is not null then
    if v_existing.organization_id <> p_organization_id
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

  -- Platform provider keys only (Admin → Provider Keys).
  select encrypted_key
    into v_key
    from public.provider_configs
   where provider = 'gemini'
     and active = true
     and validation_status = 'valid'
   limit 1;
  if v_key is null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'provider_unavailable'
    );
  end if;
  v_model_key_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_model_started_at
  ))::numeric, 3);

  if v_existing.request_id is null then
    begin
      insert into public.chat_request_reservations (
        request_id, organization_id, billing_user_id, subscription_id,
        visitor_id, session_id, surface, period, widget_key_version, expires_at
      ) values (
        p_request_id, p_organization_id, null, null,
        p_visitor_id, p_session_id, p_surface, v_period, p_widget_key_version,
        pg_catalog.clock_timestamp()
          + pg_catalog.make_interval(secs => greatest(
              30, least(p_reservation_ttl_seconds, 900)
            ))
      );
    exception when unique_violation then
      return pg_catalog.jsonb_build_object(
        'authorized', true,
        'allowed', false,
        'reason', 'session_in_flight',
        'retryAfterSeconds', 1
      );
    end;
  end if;

  -- Compatibility for the app deployed before this migration, which refuses a
  -- payload without billingUserId. Remove with the organization_members table.
  select om.user_id into v_compat_user
    from public.organization_members om
   where om.organization_id = p_organization_id and om.role = 'owner'
   order by om.created_at asc
   limit 1;

  return pg_catalog.jsonb_build_object(
    'authorized', true,
    'allowed', true,
    'requestId', p_request_id,
    'reservationId', p_request_id,
    'reservationStatus',
      case when v_existing.request_id is null then 'created' else 'existing' end,
    'billingUserId', v_compat_user,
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

create or replace function private.prepare_widget_chat_base(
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
    null,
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

-- The dashboard chat tester: any active staff member may use it for any
-- organization (it used to require org membership and an owner).
create or replace function private.prepare_dashboard_chat_base(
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
  v_widget_key_version integer;
  v_result jsonb;
  v_started_at timestamptz := pg_catalog.clock_timestamp();
  v_authorization_ms numeric := 0;
begin
  if p_authenticated_user_id is null
     or not private.is_staff_user(p_authenticated_user_id) then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'not_member'
    );
  end if;

  select o.widget_key_version into v_widget_key_version
    from public.organizations o where o.id = p_organization_id;
  if v_widget_key_version is null then
    return pg_catalog.jsonb_build_object(
      'authorized', true, 'allowed', false, 'reason', 'invalid_request'
    );
  end if;

  v_authorization_ms := pg_catalog.round((1000 * extract(
    epoch from pg_catalog.clock_timestamp() - v_started_at
  ))::numeric, 3);
  v_result := private.reserve_chat_request(
    p_request_id,
    p_organization_id,
    null,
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

-- Settle a chat: store the visitor state and result and queue post-processing.
-- No usage, credit or ledger rows any more.
create or replace function private.complete_chat_request_base(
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
  v_reservation public.chat_request_reservations%rowtype;
  v_result public.chat_request_results%rowtype;
  v_profile jsonb := coalesce(
    nullif(p_state->'profile', 'null'::jsonb), '{}'::jsonb
  );
  v_ignored_count integer := 0;
  v_queue_message_id bigint;
  v_result_payload jsonb := '{}'::jsonb;
  v_postprocess_payload jsonb := '{}'::jsonb;
begin
  if p_request_id is null
     or pg_catalog.jsonb_typeof(coalesce(p_state, '{}'::jsonb)) <> 'object'
     or pg_catalog.jsonb_typeof(coalesce(p_postprocess, '{}'::jsonb)) <> 'object' then
    return pg_catalog.jsonb_build_object('completed', false, 'idempotent', false);
  end if;

  select * into v_reservation
    from public.chat_request_reservations
   where request_id = p_request_id
   for update;
  if v_reservation.request_id is null then
    return pg_catalog.jsonb_build_object('completed', false, 'idempotent', false);
  end if;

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
    'usageEventId', p_request_id
  );
end;
$$;

create or replace function public.release_chat_request(p_request_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.chat_request_reservations%rowtype;
begin
  select * into v_reservation
    from public.chat_request_reservations
   where request_id = p_request_id
   for update;
  if v_reservation.request_id is null then
    return pg_catalog.jsonb_build_object('released', false, 'idempotent', false);
  end if;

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

  return pg_catalog.jsonb_build_object('released', true, 'idempotent', false);
end;
$$;

-- Expire a session's stale reservations so the next message can go through.
-- Returns 0: there are no credits to refund any more.
create or replace function private.refund_expired_session_reservations(
  p_organization_id uuid,
  p_session_id uuid
)
returns numeric
language plpgsql
set search_path = ''
as $$
begin
  if p_session_id is null then
    return 0;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_session_id::text, 9137)
  );
  update public.chat_request_reservations
     set status = 'expired',
         released_at = pg_catalog.clock_timestamp(),
         release_reason = 'reservation_expired',
         updated_at = pg_catalog.clock_timestamp()
   where organization_id = p_organization_id
     and session_id = p_session_id
     and status = 'reserved'
     and expires_at <= pg_catalog.clock_timestamp();
  return 0;
end;
$$;

-- Cron recovery: expire abandoned reservations in batches. Keeps its old
-- result keys for the cron status report; credits are always 0 now.
create or replace function private.refund_expired_chat_reservations_global(
  p_batch_size integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch_size integer := greatest(
    1, least(coalesce(p_batch_size, 100), 500)
  );
  v_reservations integer := 0;
begin
  with candidates as (
    select r.request_id
      from public.chat_request_reservations r
     where r.status = 'reserved'
       and r.expires_at <= pg_catalog.clock_timestamp()
     order by r.expires_at, r.request_id
     limit v_batch_size
     for update of r skip locked
  ), expired as (
    update public.chat_request_reservations r
       set status = 'expired',
           released_at = pg_catalog.clock_timestamp(),
           release_reason = 'reservation_expired',
           updated_at = pg_catalog.clock_timestamp()
      from candidates c
     where r.request_id = c.request_id
       and r.status = 'reserved'
    returning 1
  )
  select pg_catalog.count(*)::integer into v_reservations from expired;

  return pg_catalog.jsonb_build_object(
    'subscriptions', 0,
    'expiredReservations', v_reservations,
    'refundedCredits', 0,
    'batchSize', v_batch_size
  );
end;
$$;
