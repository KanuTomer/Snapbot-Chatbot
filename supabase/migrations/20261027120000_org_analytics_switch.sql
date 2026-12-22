-- Per-org analytics switch (27 Oct 2026). Lead analysis is opt-in, so it is
-- off by default and for every existing org. Off means no saved conversation history, retrieval logs,
-- AI lead qualification, visit/geo tracking, lead fields or contact asks.
-- The answer cache and current chat memory are unaffected.

alter table public.organizations
  add column analytics_enabled boolean not null default false;

comment on column public.organizations.analytics_enabled is
  'When false, chats skip history, retrieval logs, qualification, geo tracking, lead fields and contact asks.';

-- The prepare RPCs already return this object; the flag rides along with it
-- so chat turns read it without another query.
create or replace function private.load_assistant_settings(p_organization_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'platform',
    (select pg_catalog.to_jsonb(p) - 'id' - 'updated_at'
       from public.platform_assistant_settings p
      where p.id),
    'organization',
    (select pg_catalog.to_jsonb(o) - 'organization_id' - 'updated_at'
       from public.organization_assistant_settings o
      where o.organization_id = p_organization_id),
    'analyticsEnabled',
    (select org.analytics_enabled
       from public.organizations org
      where org.id = p_organization_id)
  );
$$;

revoke all on function private.load_assistant_settings(uuid)
  from public, anon, authenticated, service_role;
