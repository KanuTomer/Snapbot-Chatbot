-- The memory settlement helper was introduced against an earlier reservation
-- prototype that called the request surface `source`. The canonical schema
-- uses `surface`; correct the helper forward-only so already-applied history
-- remains immutable.

create or replace function private.append_chat_session_memory(
  p_request_id uuid,
  p_memory jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.chat_request_reservations%rowtype;
  v_turns jsonb := '[]'::jsonb;
  v_incoming jsonb := coalesce(p_memory->'turns', '[]'::jsonb);
  v_combined jsonb;
  v_widget_session uuid;
  v_dashboard_session uuid;
  v_dashboard_user uuid;
begin
  if jsonb_typeof(v_incoming) <> 'array' then return; end if;
  select * into v_reservation from public.chat_request_reservations
   where request_id = p_request_id;
  if v_reservation.request_id is null then return; end if;

  if v_reservation.surface = 'widget'
     and v_reservation.session_id is not null
     and v_reservation.visitor_id is not null then
    v_widget_session := v_reservation.session_id;
    select turns into v_turns from public.chat_session_memory
     where organization_id = v_reservation.organization_id
       and widget_session_id = v_widget_session
     for update;
    v_combined := coalesce(v_turns, '[]'::jsonb) || v_incoming;
    select coalesce(jsonb_agg(value order by ord), '[]'::jsonb) into v_combined
      from jsonb_array_elements(v_combined) with ordinality item(value, ord)
     where ord > greatest(jsonb_array_length(v_combined) - 8, 0);
    insert into public.chat_session_memory (
      organization_id, widget_session_id, visitor_id, turns, updated_at, expires_at
    ) values (
      v_reservation.organization_id, v_widget_session, v_reservation.visitor_id,
      v_combined, pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + interval '2 hours'
    ) on conflict (organization_id, widget_session_id) where widget_session_id is not null do update set
      turns = excluded.turns,
      updated_at = excluded.updated_at,
      expires_at = excluded.expires_at;
  elsif v_reservation.surface = 'dashboard'
        and v_reservation.dashboard_session_id is not null then
    v_dashboard_session := v_reservation.dashboard_session_id;
    select user_id into v_dashboard_user from public.dashboard_chat_sessions
     where id = v_dashboard_session
       and organization_id = v_reservation.organization_id;
    if v_dashboard_user is null then return; end if;
    select turns into v_turns from public.chat_session_memory
     where organization_id = v_reservation.organization_id
       and dashboard_session_id = v_dashboard_session
     for update;
    v_combined := coalesce(v_turns, '[]'::jsonb) || v_incoming;
    select coalesce(jsonb_agg(value order by ord), '[]'::jsonb) into v_combined
      from jsonb_array_elements(v_combined) with ordinality item(value, ord)
     where ord > greatest(jsonb_array_length(v_combined) - 8, 0);
    insert into public.chat_session_memory (
      organization_id, dashboard_session_id, dashboard_user_id, turns, updated_at, expires_at
    ) values (
      v_reservation.organization_id, v_dashboard_session, v_dashboard_user,
      v_combined, pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp() + interval '2 hours'
    ) on conflict (organization_id, dashboard_session_id) where dashboard_session_id is not null do update set
      turns = excluded.turns,
      updated_at = excluded.updated_at,
      expires_at = excluded.expires_at;
  end if;
end;
$$;

revoke all on function private.append_chat_session_memory(uuid, jsonb)
  from public, anon, authenticated, service_role;
