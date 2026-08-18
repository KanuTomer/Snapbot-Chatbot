-- The initial memory migration used the pre-refactor reservation column name
-- in this wrapper. Keep the correction forward-only because the first
-- migration is already applied to development projects.

create or replace function public.prepare_dashboard_chat(
  p_request_id uuid,
  p_organization_id uuid,
  p_authenticated_user_id uuid,
  p_dashboard_session_id uuid,
  p_reservation_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.ensure_dashboard_chat_session(
    p_organization_id, p_authenticated_user_id, p_dashboard_session_id
  ) then
    return pg_catalog.jsonb_build_object(
      'authorized', false, 'allowed', false, 'reason', 'invalid_dashboard_session'
    );
  end if;
  v_result := public.prepare_dashboard_chat(
    p_request_id, p_organization_id, p_authenticated_user_id, p_reservation_ttl_seconds
  );
  if coalesce((v_result->>'authorized')::boolean, false)
     and coalesce((v_result->>'allowed')::boolean, false) then
    update public.chat_request_reservations
       set dashboard_session_id = p_dashboard_session_id,
           updated_at = pg_catalog.clock_timestamp()
     where request_id = p_request_id
       and organization_id = p_organization_id
       and surface = 'dashboard';
    v_result := jsonb_set(
      v_result,
      '{conversationMemory}',
      private.load_dashboard_conversation_memory(
        p_organization_id, p_authenticated_user_id, p_dashboard_session_id
      ),
      true
    );
  end if;
  return v_result;
end;
$$;

revoke all on function public.prepare_dashboard_chat(uuid, uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.prepare_dashboard_chat(uuid, uuid, uuid, uuid, integer)
  to service_role;
