-- Organizations stand alone, part 3: drop the billing and membership system
-- (28 Oct 2026).
--
-- Parts 1 and 2 (20261028160000, 20261028161000) stopped every use of plans,
-- subscriptions, credits, usage limits, suspension and org membership, and
-- the app that relies on them is live. This removes what is left. Billing
-- history is dropped without an export (agreed 28 Oct 2026); AI spend
-- (ai_usage_events) is the record of cost now.

-- Chat preparation no longer looks up an owner. The payload's billingUserId
-- was only kept for the app deployed before part 1.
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

-- The last policies that call the old membership helpers become plain staff
-- checks, so the helpers can go.
drop policy "Members can view their organizations" on public.organizations;
drop policy "Owners and admins can update organizations" on public.organizations;
create policy "Staff can select organizations" on public.organizations
  for select to authenticated using (public.is_active_staff());
create policy "Staff can update organizations" on public.organizations
  for update to authenticated
  using (public.is_active_staff()) with check (public.is_active_staff());

drop policy "Org members read assistant settings" on public.organization_assistant_settings;
drop policy "Org owners and admins insert assistant settings" on public.organization_assistant_settings;
drop policy "Org owners and admins update assistant settings" on public.organization_assistant_settings;
create policy "Staff can select organization_assistant_settings"
  on public.organization_assistant_settings
  for select to authenticated using (public.is_active_staff());
create policy "Staff can insert organization_assistant_settings"
  on public.organization_assistant_settings
  for insert to authenticated with check (public.is_active_staff());
create policy "Staff can update organization_assistant_settings"
  on public.organization_assistant_settings
  for update to authenticated
  using (public.is_active_staff()) with check (public.is_active_staff());

-- Reservations no longer belong to a user or subscription.
alter table public.chat_request_reservations
  drop column subscription_id,
  drop column billing_user_id;

drop table
  public.user_api_tokens,
  public.user_api_keys,
  public.organization_invites,
  public.organization_members,
  public.chat_usage_events,
  public.credit_transactions,
  public.payments,
  public.invoices,
  public.webhook_events,
  public.usage_tracking,
  public.subscriptions,
  public.plans;

-- After the tables: organization_members has a policy that calls
-- is_organization_member, and has_organization_role uses organization_role.
drop function public.is_organization_member(uuid);
drop function public.has_organization_role(uuid, public.organization_role[]);
drop function public.record_chat_usage(uuid, uuid, uuid, text, numeric);
drop function public.adjust_credits(uuid, numeric, text, uuid, jsonb, boolean);
drop function public.increment_usage(uuid, text, text, numeric);
drop function private.refund_expired_chat_reservations(uuid);

drop type public.invite_status;
drop type public.organization_role;
drop type public.payment_status;
drop type public.subscription_status;

-- Staff disable (Phase 3B) replaced account suspension.
alter table public.profiles drop column suspended_at;

delete from public.system_settings where key = 'trial_duration_days';
