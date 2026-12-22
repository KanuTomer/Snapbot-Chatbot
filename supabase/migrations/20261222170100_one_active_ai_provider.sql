-- One AI provider runs chat, embeddings, FAQs and lead analysis: Gemini or
-- OpenAI. Their embeddings can't be compared with each other, so turning one
-- on turns the other off.
create function private.keep_one_ai_provider_active()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active and new.provider in ('gemini', 'openai') then
    update public.provider_configs
       set active = false
     where provider in ('gemini', 'openai')
       and provider <> new.provider
       and active;
  end if;
  return new;
end;
$$;

revoke all on function private.keep_one_ai_provider_active()
  from public, anon, authenticated, service_role;

create trigger provider_configs_one_ai_provider
  before insert or update on public.provider_configs
  for each row execute function private.keep_one_ai_provider_active();

-- Same function as in 20261028180000, reading whichever AI key is active. The
-- payload field keeps its old name, encryptedGeminiKey, for the running app.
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
   where provider in ('gemini', 'openai')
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
        request_id, organization_id, visitor_id, session_id, surface, period,
        widget_key_version, expires_at
      ) values (
        p_request_id, p_organization_id, p_visitor_id, p_session_id, p_surface,
        v_period, p_widget_key_version,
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

  return pg_catalog.jsonb_build_object(
    'authorized', true,
    'allowed', true,
    'requestId', p_request_id,
    'reservationId', p_request_id,
    'reservationStatus',
      case when v_existing.request_id is null then 'created' else 'existing' end,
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

insert into public.ai_model_prices (model, input_usd_per_million, output_usd_per_million, source)
values
  ('gpt-6-luna', 0.10, 0.50, 'OpenAI pricing, 22 Dec 2026'),
  ('gpt-6.1-terra', 1.00, 5.00, 'OpenAI pricing, 22 Dec 2026'),
  ('gpt-6.2-sol', 2.00, 10.00, 'OpenAI pricing, 22 Dec 2026'),
  ('gpt-6.3-astra', 8.00, 40.00, 'OpenAI pricing, 22 Dec 2026'),
  ('gpt-5.6-luna', 0.20, 1.20, 'OpenAI pricing, 22 Dec 2026'),
  ('gpt-5.4-mini', 0.75, 4.50, 'OpenAI pricing, 22 Dec 2026'),
  ('text-embedding-3-small', 0.02, 0, 'OpenAI pricing, 22 Dec 2026')
on conflict (model) do nothing;
