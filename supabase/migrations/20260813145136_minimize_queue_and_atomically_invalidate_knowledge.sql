-- Keep PGMQ transport metadata minimal. The durable result row is authoritative
-- for organization, payload, result, and per-stage state; the queue needs only
-- the opaque request identifier used to find that row. A statement-level
-- trigger avoids one PGMQ update per result if a maintenance
-- operation ever attaches several queue messages in one statement.
create or replace function private.minimize_chat_postprocess_queue_messages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected integer;
  v_changed integer;
begin
  select pg_catalog.count(*)::integer into v_expected
    from new_results n
    left join old_results o on o.request_id = n.request_id
   where n.queue_message_id is not null
     and n.queue_message_id is distinct from o.queue_message_id;

  if v_expected = 0 then
    return null;
  end if;

  update pgmq.q_chat_postprocess q
     set message = pg_catalog.jsonb_build_object(
       'requestId', n.request_id
     )
    from new_results n
    left join old_results o on o.request_id = n.request_id
   where n.queue_message_id is not null
     and n.queue_message_id is distinct from o.queue_message_id
     and q.msg_id = n.queue_message_id;
  get diagnostics v_changed = row_count;

  if v_changed <> v_expected then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_queue_message_missing';
  end if;
  return null;
end;
$$;

revoke all on function private.minimize_chat_postprocess_queue_messages()
  from public, anon, authenticated, service_role;

drop trigger if exists chat_request_results_minimize_queue_message
  on public.chat_request_results;
create trigger chat_request_results_minimize_queue_message
after update on public.chat_request_results
referencing old table as old_results new table as new_results
for each statement execute function private.minimize_chat_postprocess_queue_messages();

-- Normalize retained development history as well as any currently visible
-- messages. This contains identifiers only and does not change delivery state.
update pgmq.q_chat_postprocess
   set message = pg_catalog.jsonb_build_object(
     'requestId', message->>'requestId'
   )
 where message->>'requestId' is not null
   and message is distinct from pg_catalog.jsonb_build_object(
     'requestId', message->>'requestId'
   );

update pgmq.a_chat_postprocess
   set message = pg_catalog.jsonb_build_object(
     'requestId', message->>'requestId'
   )
 where message->>'requestId' is not null
   and message is distinct from pg_catalog.jsonb_build_object(
     'requestId', message->>'requestId'
   );

-- Atomically advance the cache fingerprint and remove every cached answer in
-- the same database transaction as the caller's knowledge mutation.
create or replace function private.invalidate_organization_knowledge(
  p_organization_id uuid
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  update public.organizations
     set knowledge_revision = knowledge_revision + 1,
         updated_at = pg_catalog.clock_timestamp()
   where id = p_organization_id
  returning knowledge_revision into v_revision;

  -- Cascading organization deletion can fire child-table triggers after the
  -- organization row is no longer updatable. Nothing can be cached for it.
  if v_revision is null then
    return null;
  end if;

  delete from public.chat_answer_cache
   where organization_id = p_organization_id;
  return v_revision;
end;
$$;

revoke all on function private.invalidate_organization_knowledge(uuid)
  from public, anon, authenticated, service_role;

-- Preserve the existing service contract while making it an atomic
-- revision-and-cache invalidation operation.
create or replace function public.bump_knowledge_revision(
  p_organization_id uuid
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  v_revision := private.invalidate_organization_knowledge(p_organization_id);
  if v_revision is null then
    raise exception using errcode = '22023', message = 'organization_not_found';
  end if;
  return v_revision;
end;
$$;

revoke all on function public.bump_knowledge_revision(uuid)
  from public, anon, authenticated;
grant execute on function public.bump_knowledge_revision(uuid) to service_role;

create or replace function private.invalidate_knowledge_after_chunk_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
begin
  for v_organization_id in
    select distinct n.organization_id from new_chunks n
  loop
    perform private.invalidate_organization_knowledge(v_organization_id);
  end loop;
  return null;
end;
$$;

create or replace function private.invalidate_knowledge_after_chunk_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
begin
  for v_organization_id in
    select distinct o.organization_id from old_chunks o
  loop
    perform private.invalidate_organization_knowledge(v_organization_id);
  end loop;
  return null;
end;
$$;

create or replace function private.invalidate_knowledge_after_chunk_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
begin
  for v_organization_id in
    select distinct changed.organization_id
      from (
        select n.organization_id from new_chunks n
        union
        select o.organization_id from old_chunks o
      ) changed
  loop
    perform private.invalidate_organization_knowledge(v_organization_id);
  end loop;
  return null;
end;
$$;

revoke all on function private.invalidate_knowledge_after_chunk_insert()
  from public, anon, authenticated, service_role;
revoke all on function private.invalidate_knowledge_after_chunk_delete()
  from public, anon, authenticated, service_role;
revoke all on function private.invalidate_knowledge_after_chunk_update()
  from public, anon, authenticated, service_role;

drop trigger if exists document_chunks_invalidate_knowledge_insert
  on public.document_chunks;
create trigger document_chunks_invalidate_knowledge_insert
after insert on public.document_chunks
referencing new table as new_chunks
for each statement execute function private.invalidate_knowledge_after_chunk_insert();

drop trigger if exists document_chunks_invalidate_knowledge_delete
  on public.document_chunks;
create trigger document_chunks_invalidate_knowledge_delete
after delete on public.document_chunks
referencing old table as old_chunks
for each statement execute function private.invalidate_knowledge_after_chunk_delete();

drop trigger if exists document_chunks_invalidate_knowledge_update
  on public.document_chunks;
create trigger document_chunks_invalidate_knowledge_update
after update on public.document_chunks
referencing old table as old_chunks new table as new_chunks
for each statement execute function private.invalidate_knowledge_after_chunk_update();
