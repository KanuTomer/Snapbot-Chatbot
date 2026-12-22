-- The Team page's role now decides admin access. The RLS policies on
-- provider_configs, system_settings and platform_assistant_settings all go
-- through this function, so they follow the role without being changed.
-- A disabled staff member has no role, so loses access straight away.
-- profiles.platform_role is no longer read for access.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_staff_role() = 'admin', false);
$$;
