-- SnapBot low-latency chat foundation.

alter table public.organizations
  add column if not exists knowledge_revision bigint not null default 1;

alter table public.provider_configs
  add column if not exists validation_status text not null default 'pending'
    check (validation_status in ('pending', 'valid', 'invalid')),
  add column if not exists last_validated_at timestamptz,
  add column if not exists validation_error_code text;

alter table public.user_api_keys
  add column if not exists validation_status text not null default 'pending'
    check (validation_status in ('pending', 'valid', 'invalid')),
  add column if not exists last_validated_at timestamptz,
  add column if not exists validation_error_code text;

create table if not exists public.chat_usage_events (
  request_id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  period text not null,
  credit_cost numeric(12, 2) not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists chat_usage_events_org_created_idx
  on public.chat_usage_events (organization_id, created_at desc);

alter table public.chat_usage_events enable row level security;

-- Service role only. No browser policies are intentionally defined.
revoke all on public.chat_usage_events from anon, authenticated;

create or replace function public.prepare_widget_chat(
  p_organization_id uuid,
  p_widget_key text,
  p_rate_limit int default 40
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_owner uuid;
  v_profile public.profiles%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_usage public.usage_tracking%rowtype;
  v_model text;
  v_period text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  v_rate jsonb;
  v_key text;
  v_user_model text;
  v_key_source text;
  v_knowledge_revision bigint;
  v_maintenance boolean := false;
begin
  if not exists (
    select 1 from public.organizations
    where id = p_organization_id
      and widget_key = p_widget_key
      and widget_key is not null
  ) then
    return jsonb_build_object('authorized', false, 'reason', 'invalid_widget');
  end if;

  v_rate := public.increment_rate_limit_bucket(
    'org:' || p_organization_id::text || ':chat:1m', 60, p_rate_limit
  );
  if coalesce((v_rate->>'allowed')::boolean, true) is false then
    return jsonb_build_object(
      'authorized', true,
      'allowed', false,
      'reason', 'rate_limit',
      'retryAfterSeconds', coalesce((v_rate->>'retry_after_seconds')::int, 60)
    );
  end if;

  select coalesce((value #>> '{}')::boolean, false)
    into v_maintenance
    from public.system_settings where key = 'maintenance_mode';
  if v_maintenance then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'maintenance');
  end if;

  select om.user_id into v_owner
    from public.organization_members om
    where om.organization_id = p_organization_id and om.role = 'owner'
    order by om.created_at asc limit 1;
  if v_owner is null then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'owner_missing');
  end if;

  select * into v_profile from public.profiles where id = v_owner;
  if v_profile.suspended_at is not null then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'suspended');
  end if;

  select * into v_subscription from public.subscriptions
    where user_id = v_owner order by created_at desc limit 1;
  if v_subscription.id is null then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'subscription_inactive');
  end if;
  select * into v_plan from public.plans where id = v_subscription.plan_id;

  if v_subscription.billing_period_start is not null then
    v_period := to_char(v_subscription.billing_period_start at time zone 'UTC', 'YYYY-MM');
  end if;
  select * into v_usage from public.usage_tracking
    where user_id = v_owner and period = v_period;

  if v_subscription.status = 'expired'
     or (v_subscription.status = 'trialing' and v_subscription.trial_ends_at is not null and v_subscription.trial_ends_at <= now())
     or (v_subscription.status = 'active' and v_subscription.expires_at is not null and v_subscription.expires_at <= now())
     or (v_subscription.status = 'past_due' and (v_subscription.grace_ends_at is null or v_subscription.grace_ends_at <= now()))
     or (v_subscription.status = 'cancelled' and (v_subscription.expires_at is null or v_subscription.expires_at <= now())) then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'subscription_inactive');
  end if;
  if coalesce(v_usage.messages_used, 0) + 1 > v_plan.max_messages then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'message_limit');
  end if;
  if v_subscription.credits_remaining < 1 then
    return jsonb_build_object('authorized', true, 'allowed', false, 'reason', 'credits');
  end if;

  select coalesce(ws.chat_model, (select value #>> '{}' from public.system_settings where key = 'default_ai_model'), 'gemini-2.5-flash')
    into v_model from public.organizations o
    left join public.widget_settings ws on ws.organization_id = o.id
    where o.id = p_organization_id;

  if v_plan.allow_custom_api and not v_plan.allow_managed_api then
    select encrypted_key, chat_model into v_key, v_user_model from public.user_api_keys
      where user_id = v_owner and provider = 'gemini' and active = true
        and validation_status = 'valid' limit 1;
    v_key_source := 'user';
    v_model := coalesce(v_user_model, v_model);
  else
    select encrypted_key into v_key from public.provider_configs
      where provider = 'gemini' and active = true
        and validation_status = 'valid' limit 1;
    v_key_source := 'platform';
  end if;

  select knowledge_revision into v_knowledge_revision
    from public.organizations where id = p_organization_id;

  return jsonb_build_object(
    'authorized', true,
    'allowed', true,
    'billingUserId', v_owner,
    'period', v_period,
    'chatModel', v_model,
    'encryptedGeminiKey', v_key,
    'keySource', v_key_source,
    'knowledgeRevision', coalesce(v_knowledge_revision, 1)
  );
end;
$$;

revoke all on function public.prepare_widget_chat(uuid, text, int) from public, anon, authenticated;
grant execute on function public.prepare_widget_chat(uuid, text, int) to service_role;

create or replace function public.record_chat_usage(
  p_request_id uuid,
  p_organization_id uuid,
  p_user_id uuid,
  p_period text,
  p_credit_cost numeric default 1
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subscription public.subscriptions%rowtype;
  v_balance numeric;
begin
  insert into public.chat_usage_events(request_id, organization_id, user_id, period, credit_cost)
  values (p_request_id, p_organization_id, p_user_id, p_period, p_credit_cost)
  on conflict (request_id) do nothing;
  if not found then return false; end if;

  insert into public.usage_tracking(user_id, period, messages_used, credits_used)
  values (p_user_id, p_period, 1, p_credit_cost)
  on conflict (user_id, period) do update set
    messages_used = public.usage_tracking.messages_used + 1,
    credits_used = public.usage_tracking.credits_used + excluded.credits_used,
    updated_at = now();

  select * into v_subscription from public.subscriptions
    where user_id = p_user_id order by created_at desc limit 1 for update;
  if v_subscription.id is null then raise exception 'Subscription not found'; end if;
  v_balance := greatest(0, v_subscription.credits_remaining - p_credit_cost);
  update public.subscriptions set credits_remaining = v_balance where id = v_subscription.id;
  insert into public.credit_transactions(user_id, amount, balance_after, reason, organization_id, metadata)
  values (p_user_id, -p_credit_cost, v_balance, 'send_message', p_organization_id,
          jsonb_build_object('requestId', p_request_id));
  return true;
end;
$$;

revoke all on function public.record_chat_usage(uuid, uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.record_chat_usage(uuid, uuid, uuid, text, numeric) to service_role;

create or replace function public.bump_knowledge_revision(p_organization_id uuid)
returns bigint
language sql
security definer
set search_path = public
as $$
  update public.organizations
  set knowledge_revision = knowledge_revision + 1, updated_at = now()
  where id = p_organization_id
  returning knowledge_revision;
$$;

revoke all on function public.bump_knowledge_revision(uuid) from public, anon, authenticated;
grant execute on function public.bump_knowledge_revision(uuid) to service_role;

-- Public widget requests are authorized in prepare_widget_chat. Vector search
-- and rate-limit maintenance are server-only so internal rows are never
-- reachable through the Data API.
revoke all on function public.match_document_chunks(extensions.vector, uuid, int, float, uuid)
  from public, anon, authenticated;
grant execute on function public.match_document_chunks(extensions.vector, uuid, int, float, uuid)
  to service_role;

revoke all on function public.increment_rate_limit_bucket(text, int, int)
  from public, anon, authenticated;
grant execute on function public.increment_rate_limit_bucket(text, int, int)
  to service_role;

revoke all on function public.cleanup_rate_limit_buckets(int)
  from public, anon, authenticated;
grant execute on function public.cleanup_rate_limit_buckets(int)
  to service_role;
