-- Team changes are authorized in server actions and executed with service_role.
-- Browser table access is read-only so an organization admin cannot promote
-- themselves to owner or demote/delete another owner by calling PostgREST.
drop policy if exists "Owners and admins can update members"
  on public.organization_members;
drop policy if exists "Owners can delete members"
  on public.organization_members;

revoke insert, update, delete, truncate, references, trigger
  on table public.organization_members from public, anon, authenticated;
grant select on table public.organization_members to authenticated;

-- Direct organization inserts bypassed the subscription/chatbot quota and
-- could create orphan organizations. Creation now uses the service-only,
-- user-bound RPC below; normal browser access keeps select/update only.
drop policy if exists "Authenticated users can create organizations"
  on public.organizations;
revoke insert, delete, truncate, references, trigger
  on table public.organizations from public, anon, authenticated;

revoke all on function public.create_organization(text, text)
  from public, anon, authenticated, service_role;
drop function public.create_organization(text, text);

create function public.create_organization_for_user(
  p_authenticated_user_id uuid,
  p_org_name text,
  p_base_slug text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_owned_count integer;
  v_organization_id uuid;
  v_slug text;
  v_suffix integer := 1;
  v_maintenance boolean := false;
begin
  if p_authenticated_user_id is null
     or p_org_name is null
     or char_length(btrim(p_org_name)) < 2
     or char_length(btrim(p_org_name)) > 50
     or p_base_slug is null
     or char_length(p_base_slug) < 1
     or char_length(p_base_slug) > 100
     or p_base_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    return pg_catalog.jsonb_build_object(
      'created', false, 'reason', 'invalid_input'
    );
  end if;

  -- Serialize quota checks for the same account so concurrent requests cannot
  -- both observe a free chatbot slot.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'create-organization:' || p_authenticated_user_id::text,
      0
    )
  );

  select * into v_profile
    from public.profiles
   where id = p_authenticated_user_id;
  if v_profile.id is null or v_profile.suspended_at is not null then
    return pg_catalog.jsonb_build_object(
      'created', false, 'reason', 'account_unavailable'
    );
  end if;

  select coalesce((ss.value #>> '{}')::boolean, false)
    into v_maintenance
    from public.system_settings ss
   where ss.key = 'maintenance_mode';
  if coalesce(v_maintenance, false) then
    return pg_catalog.jsonb_build_object(
      'created', false, 'reason', 'maintenance'
    );
  end if;

  select * into v_subscription
    from public.subscriptions
   where user_id = p_authenticated_user_id
   order by created_at desc
   limit 1
   for update;
  if v_subscription.id is null then
    return pg_catalog.jsonb_build_object(
      'created', false, 'reason', 'subscription_inactive'
    );
  end if;

  select * into v_plan
    from public.plans
   where id = v_subscription.plan_id;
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
      'created', false, 'reason', 'subscription_inactive'
    );
  end if;

  select count(*)::integer into v_owned_count
    from public.organization_members
   where user_id = p_authenticated_user_id
     and role = 'owner';
  if v_owned_count >= v_plan.max_chatbots then
    return pg_catalog.jsonb_build_object(
      'created', false,
      'reason', 'chatbot_limit',
      'limit', v_plan.max_chatbots
    );
  end if;

  v_slug := p_base_slug;
  loop
    begin
      insert into public.organizations (name, slug)
      values (btrim(p_org_name), v_slug)
      returning id into v_organization_id;
      exit;
    exception when unique_violation then
      v_slug := p_base_slug || '-' || v_suffix::text;
      v_suffix := v_suffix + 1;
      if v_suffix > 10000 then
        return pg_catalog.jsonb_build_object(
          'created', false, 'reason', 'slug_unavailable'
        );
      end if;
    end;
  end loop;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_organization_id, p_authenticated_user_id, 'owner');

  return pg_catalog.jsonb_build_object(
    'created', true,
    'organizationId', v_organization_id,
    'slug', v_slug
  );
end;
$$;

revoke all on function public.create_organization_for_user(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_organization_for_user(uuid, text, text)
  to service_role;
