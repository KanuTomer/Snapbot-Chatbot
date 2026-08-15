-- Close two browser-writable privilege-escalation paths left by the initial
-- schema. Organization creation remains available through the authenticated
-- SECURITY DEFINER create_organization RPC, and invitation acceptance remains
-- a server/service-role operation in lib/actions/team.ts.

drop policy if exists "Authenticated users can join as member"
  on public.organization_members;

revoke insert on table public.organization_members
  from public, anon, authenticated;

-- The current self-service profile action updates full_name only. Revoke the
-- table-wide UPDATE grant (which also exposed platform_role) and grant the
-- browser only that one column. Platform-admin changes remain service-role-only.
drop policy if exists "Users can update their own profile" on public.profiles;

create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke update on table public.profiles from public, anon, authenticated;
grant update (full_name) on table public.profiles to authenticated;
