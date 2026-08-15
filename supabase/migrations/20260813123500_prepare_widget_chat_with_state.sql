-- Return the widget visitor's conversation state from the already-required
-- preparation RPC. This removes one Supabase network round trip per reply.

drop function if exists public.prepare_widget_chat(uuid, text, int);

create function public.prepare_widget_chat(
  p_organization_id uuid,
  p_widget_key text,
  p_visitor_id uuid default null,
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
  v_conversation_state jsonb;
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

  select coalesce(ws.chat_model, (select value #>> '{}' from public.system_settings where key = 'default_ai_model'), 'gemini-3.5-flash-lite')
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

  if p_visitor_id is not null then
    select jsonb_build_object(
      'visitorId', p_visitor_id,
      'profile', jsonb_build_object(
        'name', vp.name,
        'email', vp.email,
        'phone', vp.phone,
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
    ) into v_conversation_state
    from public.visitor_profiles vp
    where vp.organization_id = p_organization_id
      and vp.visitor_id = p_visitor_id;
  end if;

  if v_conversation_state is null then
    v_conversation_state := jsonb_build_object(
      'visitorId', p_visitor_id,
      'profile', null,
      'pendingIntent', null,
      'conversationLanguage', null,
      'conversationStage', null,
      'qualificationIgnoredCount', 0
    );
  end if;

  return jsonb_build_object(
    'authorized', true,
    'allowed', true,
    'billingUserId', v_owner,
    'period', v_period,
    'chatModel', v_model,
    'encryptedGeminiKey', v_key,
    'keySource', v_key_source,
    'knowledgeRevision', coalesce(v_knowledge_revision, 1),
    'conversationState', v_conversation_state
  );
end;
$$;

revoke all on function public.prepare_widget_chat(uuid, text, uuid, int) from public, anon, authenticated;
grant execute on function public.prepare_widget_chat(uuid, text, uuid, int) to service_role;
