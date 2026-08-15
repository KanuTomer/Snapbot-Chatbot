-- Gemini quota exhaustion is an expected operational deferral, not a failed
-- post-processing stage. Keep it durable and bounded without consuming the
-- genuine write-failure retry budget.

alter table public.chat_request_results
  add column if not exists postprocess_defer_attempts integer not null default 0;

do $$
begin
  if not exists (
    select 1
      from pg_catalog.pg_constraint
     where conname = 'chat_request_results_postprocess_defer_attempts_nonnegative'
       and conrelid = 'public.chat_request_results'::regclass
  ) then
    alter table public.chat_request_results
      add constraint chat_request_results_postprocess_defer_attempts_nonnegative
      check (postprocess_defer_attempts >= 0);
  end if;
end;
$$;

create or replace function public.defer_chat_postprocess(
  p_msg_id bigint,
  p_reason text,
  p_retry_delay_seconds integer default 60
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result public.chat_request_results%rowtype;
  v_reason text := pg_catalog.left(
    coalesce(nullif(pg_catalog.btrim(p_reason), ''), 'qualification_rate_limited'),
    120
  );
  v_requested_delay integer := greatest(60, least(coalesce(p_retry_delay_seconds, 60), 3600));
  v_backoff integer;
  v_delay integer;
  v_retry_at timestamptz;
  v_next_defer_attempts integer;
  v_archived boolean := false;
  v_max_deferrals constant integer := 48;
begin
  if v_reason not in ('qualification_rate_limited', 'provider_rate_limited') then
    raise exception using errcode = '22023', message = 'invalid_postprocess_deferral_reason';
  end if;

  select * into v_result
    from public.chat_request_results
   where queue_message_id = p_msg_id
   for update;
  if v_result.request_id is null then
    return pg_catalog.jsonb_build_object(
      'deferred', false, 'idempotent', false, 'deadLettered', false
    );
  end if;
  if v_result.postprocess_completed_at is not null then
    return pg_catalog.jsonb_build_object(
      'deferred', false, 'idempotent', true, 'deadLettered', false
    );
  end if;
  if v_result.postprocess_dead_lettered_at is not null then
    return pg_catalog.jsonb_build_object(
      'deferred', false,
      'idempotent', true,
      'deadLettered', true,
      'deferAttempts', v_result.postprocess_defer_attempts
    );
  end if;

  v_next_defer_attempts := coalesce(v_result.postprocess_defer_attempts, 0) + 1;
  if v_next_defer_attempts >= v_max_deferrals then
    select pgmq.archive('chat_postprocess', p_msg_id) into v_archived;
    if not coalesce(v_archived, false) then
      return pg_catalog.jsonb_build_object(
        'deferred', false, 'idempotent', false, 'deadLettered', false
      );
    end if;
    update public.chat_request_results
       set postprocess_defer_attempts = v_next_defer_attempts,
           postprocess_last_error_class = v_reason,
           postprocess_available_at = pg_catalog.clock_timestamp(),
           postprocess_dead_lettered_at = pg_catalog.clock_timestamp(),
           postprocess_dead_letter_reason = 'qualification_deferral_exhausted',
           updated_at = pg_catalog.clock_timestamp()
     where request_id = v_result.request_id;
    return pg_catalog.jsonb_build_object(
      'deferred', false,
      'idempotent', false,
      'deadLettered', true,
      'deferAttempts', v_next_defer_attempts,
      'maxDeferrals', v_max_deferrals
    );
  end if;

  v_backoff := least(
    3600,
    30 * ((2 ^ least(coalesce(v_result.postprocess_defer_attempts, 0), 7))::integer)
  );
  v_delay := greatest(v_requested_delay, v_backoff);
  update pgmq.q_chat_postprocess
     set vt = pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => v_delay)
   where msg_id = p_msg_id;
  if not found then
    return pg_catalog.jsonb_build_object(
      'deferred', false, 'idempotent', false, 'deadLettered', false
    );
  end if;
  v_retry_at := pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => v_delay);
  update public.chat_request_results
     set postprocess_defer_attempts = v_next_defer_attempts,
         postprocess_last_error_class = v_reason,
         postprocess_available_at = v_retry_at,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = v_result.request_id;
  return pg_catalog.jsonb_build_object(
    'deferred', true,
    'idempotent', false,
    'deadLettered', false,
    'deferAttempts', v_next_defer_attempts,
    'retryAt', v_retry_at
  );
end;
$$;

revoke all on function public.defer_chat_postprocess(bigint, text, integer)
  from public, anon, authenticated;
grant execute on function public.defer_chat_postprocess(bigint, text, integer)
  to service_role;

-- This is intentionally not a generic replay tool. It can recover only
-- explicit synthetic benchmark IDs where deterministic stages have already
-- succeeded and Gemini quota exhaustion was the sole unfinished stage.
create or replace function public.requeue_synthetic_qualification_postprocess_dead_letters(
  p_organization_id uuid,
  p_request_ids uuid[]
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result public.chat_request_results%rowtype;
  v_queue_message_id bigint;
  v_requeued integer := 0;
  v_requested integer := coalesce(pg_catalog.cardinality(p_request_ids), 0);
begin
  if p_organization_id is null or v_requested < 1 or v_requested > 25 then
    raise exception using errcode = '22023', message = 'invalid_synthetic_dead_letter_requeue_request';
  end if;
  if not exists (
    select 1
      from public.organizations o
     where o.id = p_organization_id
       and o.slug like '%synthetic%'
  ) then
    raise exception using errcode = '42501', message = 'synthetic_organization_required';
  end if;

  for v_result in
    select r.*
      from public.chat_request_results r
     where r.organization_id = p_organization_id
       and r.request_id = any(p_request_ids)
       and r.postprocess_completed_at is null
       and r.postprocess_dead_lettered_at is not null
       and r.postprocess_dead_letter_reason in (
         'qualification_rate_limited', 'provider_rate_limited', 'providererror'
       )
       and coalesce(r.postprocess_state #>> '{history,status}', '') = 'completed'
       and coalesce(r.postprocess_state #>> '{cache,status}', '') = 'completed'
       and coalesce(r.postprocess_state #>> '{retrieval,status}', '') = 'completed'
       and coalesce(r.postprocess_state #>> '{qualification,status}', '') <> 'completed'
     order by r.created_at
     for update of r
  loop
    select pgmq.send(
      'chat_postprocess',
      pg_catalog.jsonb_build_object('requestId', v_result.request_id),
      0
    ) into v_queue_message_id;
    update public.chat_request_results
       set queue_message_id = v_queue_message_id,
           postprocess_attempts = 0,
           postprocess_defer_attempts = 0,
           postprocess_last_error_class = null,
           postprocess_available_at = pg_catalog.clock_timestamp(),
           postprocess_dead_lettered_at = null,
           postprocess_dead_letter_reason = null,
           updated_at = pg_catalog.clock_timestamp()
     where request_id = v_result.request_id;
    v_requeued := v_requeued + 1;
  end loop;

  return pg_catalog.jsonb_build_object(
    'requested', v_requested,
    'requeued', v_requeued,
    'maxRequests', 25
  );
end;
$$;

revoke all on function public.requeue_synthetic_qualification_postprocess_dead_letters(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.requeue_synthetic_qualification_postprocess_dead_letters(uuid, uuid[])
  to service_role;
