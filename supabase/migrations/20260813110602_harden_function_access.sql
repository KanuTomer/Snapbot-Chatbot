-- Restrict legacy SECURITY DEFINER helpers to their intended callers.

alter function public.set_updated_at() set search_path = '';
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

revoke all on function public.create_organization(text, text)
  from public, anon;
grant execute on function public.create_organization(text, text)
  to authenticated;

revoke all on function public.is_organization_member(uuid)
  from public, anon;
grant execute on function public.is_organization_member(uuid)
  to authenticated;

revoke all on function public.has_organization_role(uuid, public.organization_role[])
  from public, anon;
grant execute on function public.has_organization_role(uuid, public.organization_role[])
  to authenticated;

revoke all on function public.is_platform_admin()
  from public, anon;
grant execute on function public.is_platform_admin()
  to authenticated;

-- These widget helpers are called only by SnapBot's server routes. Public
-- browser clients use those routes and never access SECURITY DEFINER RPCs.
revoke all on function public.verify_widget_key(uuid, text)
  from public, anon, authenticated;
grant execute on function public.verify_widget_key(uuid, text)
  to service_role;

revoke all on function public.get_widget_public_config(uuid, text)
  from public, anon, authenticated;
grant execute on function public.get_widget_public_config(uuid, text)
  to service_role;
