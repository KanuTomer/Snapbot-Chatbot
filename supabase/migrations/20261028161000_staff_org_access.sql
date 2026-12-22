-- Organizations stand alone, part 2: access by staff, not membership
-- (28 Oct 2026).
--
-- Organizations belong to the workspace. Every active staff member (Phase 3B)
-- can see and work on every organization; org-admin actions (delete an
-- organization, rotate its Site ID, the analytics switch) are limited to staff
-- admins in the app. Membership rows are no longer consulted, and the
-- organization_members / organization_invites tables are dropped later.
--
-- Additive and safe before the app deploy: the running app's own membership
-- checks still pass for existing members.

-- True for an active staff member. Used by the RLS policies below.
create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff_user(auth.uid())
$$;

revoke all on function public.is_active_staff() from public, anon;
grant execute on function public.is_active_staff() to authenticated, service_role;

-- The old membership helpers now mean "active staff", so every policy and
-- function still calling them follows the new rule. Dropped later.
create or replace function public.is_organization_member(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_staff()
$$;

create or replace function public.has_organization_role(
  org_id uuid,
  allowed_roles public.organization_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_staff()
$$;

-- Replace every policy that checks organization_members inline with the
-- staff check, keeping the command (read, insert, update, delete).
do $$
declare
  v_policy record;
  v_name text;
begin
  for v_policy in
    select tablename, policyname, cmd
      from pg_policies
     where schemaname = 'public'
       and (coalesce(qual, '') ~ 'organization_members'
            or coalesce(with_check, '') ~ 'organization_members')
  loop
    execute format('drop policy %I on public.%I', v_policy.policyname, v_policy.tablename);
    v_name := format('Staff can %s %s', lower(v_policy.cmd), v_policy.tablename);
    execute format(
      'create policy %I on public.%I for %s to authenticated %s',
      v_name,
      v_policy.tablename,
      v_policy.cmd,
      case v_policy.cmd
        when 'INSERT' then 'with check (public.is_active_staff())'
        when 'SELECT' then 'using (public.is_active_staff())'
        when 'DELETE' then 'using (public.is_active_staff())'
        else 'using (public.is_active_staff()) with check (public.is_active_staff())'
      end
    );
  end loop;
end;
$$;

-- Creating an organization: any active staff member, no plan limits, no
-- owner row. Maintenance mode still blocks it.
create or replace function public.create_organization_for_user(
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

  if not private.is_staff_user(p_authenticated_user_id) then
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

  return pg_catalog.jsonb_build_object(
    'created', true,
    'organizationId', v_organization_id,
    'slug', v_slug
  );
end;
$$;
