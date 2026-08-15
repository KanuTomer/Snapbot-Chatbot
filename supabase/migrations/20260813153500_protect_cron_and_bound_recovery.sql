-- Durable recovery for chat post-processing. Runtime values are deliberately
-- supplied after deployment and stored in Vault; no preview URL or bearer
-- token is part of migration history or pg_cron's command text.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

revoke all on schema net from public, anon, authenticated;
revoke all on all functions in schema net from public, anon, authenticated;
revoke all on all tables in schema net from public, anon, authenticated;
revoke all on all sequences in schema net from public, anon, authenticated;

revoke all on schema cron from public, anon, authenticated;
revoke all on all functions in schema cron from public, anon, authenticated;
revoke all on all tables in schema cron from public, anon, authenticated;
revoke all on all sequences in schema cron from public, anon, authenticated;

create table if not exists private.chat_postprocess_http_dispatches (
  request_id bigint primary key,
  dispatched_at timestamptz not null default pg_catalog.clock_timestamp(),
  expired_reservations_refunded integer not null default 0,
  credits_refunded numeric not null default 0
);

alter table private.chat_postprocess_http_dispatches
  add column if not exists expired_reservations_refunded integer not null default 0,
  add column if not exists credits_refunded numeric not null default 0;

create index if not exists chat_postprocess_http_dispatches_dispatched_at_idx
  on private.chat_postprocess_http_dispatches (dispatched_at);

revoke all on table private.chat_postprocess_http_dispatches
  from public, anon, authenticated, service_role;

create index if not exists chat_request_reservations_expired_cleanup_idx
  on public.chat_request_reservations (expires_at, subscription_id)
  where status = 'reserved';

alter table public.chat_request_results
  add column if not exists postprocess_dead_lettered_at timestamptz,
  add column if not exists postprocess_dead_letter_reason text;

create index if not exists chat_request_results_dead_lettered_idx
  on public.chat_request_results (postprocess_dead_lettered_at)
  where postprocess_dead_lettered_at is not null;

create index if not exists chat_request_results_retryable_idx
  on public.chat_request_results (postprocess_available_at)
  where postprocess_completed_at is null
    and postprocess_dead_lettered_at is null;

create or replace function private.refund_expired_chat_reservations_global(
  p_batch_size integer default 100
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_batch_size integer := greatest(
    1, least(coalesce(p_batch_size, 100), 500)
  );
  v_subscription record;
  v_expired_count integer := 0;
  v_refund numeric := 0;
  v_subscriptions integer := 0;
  v_reservations integer := 0;
  v_credits numeric := 0;
  v_remaining integer := v_batch_size;
begin
  -- All chat settlement paths lock subscription -> reservation. Preserve that
  -- order and skip accounts that an interactive request is currently using.
  for v_subscription in
    select s.id
      from public.subscriptions s
     where exists (
       select 1
         from public.chat_request_reservations r
        where r.subscription_id = s.id
          and r.status = 'reserved'
          and r.expires_at <= pg_catalog.clock_timestamp()
     )
     order by s.id
     limit v_batch_size
     for update of s skip locked
  loop
    with candidates as (
      select r.request_id
        from public.chat_request_reservations r
       where r.subscription_id = v_subscription.id
         and r.status = 'reserved'
         and r.expires_at <= pg_catalog.clock_timestamp()
       order by r.expires_at, r.request_id
       limit v_remaining
       for update of r skip locked
    ), expired as (
      update public.chat_request_reservations r
         set status = 'expired',
             released_at = pg_catalog.clock_timestamp(),
             release_reason = 'reservation_expired',
             updated_at = pg_catalog.clock_timestamp()
        from candidates c
       where r.request_id = c.request_id
         and r.status = 'reserved'
         and r.expires_at <= pg_catalog.clock_timestamp()
      returning r.credit_cost
    )
    select pg_catalog.count(*)::integer,
           coalesce(pg_catalog.sum(credit_cost), 0)
      into v_expired_count, v_refund
      from expired;

    if v_expired_count > 0 then
      update public.subscriptions s
         set credits_remaining = s.credits_remaining + v_refund,
             updated_at = pg_catalog.clock_timestamp()
       where s.id = v_subscription.id;
      v_subscriptions := v_subscriptions + 1;
      v_reservations := v_reservations + v_expired_count;
      v_credits := v_credits + v_refund;
      v_remaining := v_remaining - v_expired_count;
    end if;

    exit when v_remaining <= 0;
  end loop;

  return pg_catalog.jsonb_build_object(
    'subscriptions', v_subscriptions,
    'expiredReservations', v_reservations,
    'refundedCredits', v_credits,
    'batchSize', v_batch_size
  );
end;
$$;

revoke all on function private.refund_expired_chat_reservations_global(integer)
  from public, anon, authenticated, service_role;

-- Queue retries are intentionally finite. The archived PGMQ row remains
-- available to database operators, while public status exposes counts only.
create or replace function public.claim_chat_postprocess(
  p_visibility_timeout_seconds integer default 120
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_msg_id bigint;
  v_read_count integer;
  v_message jsonb;
  v_request_id uuid;
  v_result public.chat_request_results%rowtype;
begin
  select q.msg_id, q.read_ct, q.message
    into v_msg_id, v_read_count, v_message
    from pgmq.read(
      'chat_postprocess',
      greatest(30, least(coalesce(p_visibility_timeout_seconds, 120), 3600)),
      1
    ) q
   limit 1;
  if v_msg_id is null then
    return null;
  end if;

  begin
    v_request_id := (v_message->>'requestId')::uuid;
  exception when others then
    perform pgmq.archive('chat_postprocess', v_msg_id);
    return null;
  end;

  select * into v_result
    from public.chat_request_results
   where request_id = v_request_id
   for update;
  if v_result.request_id is null
     or v_result.queue_message_id is distinct from v_msg_id
     or v_result.postprocess_completed_at is not null
     or v_result.postprocess_dead_lettered_at is not null then
    perform pgmq.archive('chat_postprocess', v_msg_id);
    return null;
  end if;

  if v_result.postprocess_attempts >= 12 then
    perform pgmq.archive('chat_postprocess', v_msg_id);
    update public.chat_request_results
       set postprocess_dead_lettered_at = coalesce(
             postprocess_dead_lettered_at,
             pg_catalog.clock_timestamp()
           ),
           postprocess_dead_letter_reason = coalesce(
             postprocess_dead_letter_reason,
             postprocess_last_error_class,
             'maximum_attempts_exceeded'
           ),
           postprocess_available_at = pg_catalog.clock_timestamp(),
           updated_at = pg_catalog.clock_timestamp()
     where request_id = v_request_id;
    return null;
  end if;

  return pg_catalog.jsonb_build_object(
    'msgId', v_msg_id,
    'requestId', v_request_id,
    'payload', v_result.postprocess_payload,
    'result', v_result.result_payload,
    'postprocessState', v_result.postprocess_state,
    'attempts', v_result.postprocess_attempts,
    'errorClass', v_result.postprocess_last_error_class,
    'availableAt', v_result.postprocess_available_at,
    'readCount', v_read_count
  );
end;
$$;

revoke all on function public.claim_chat_postprocess(integer)
  from public, anon, authenticated;
grant execute on function public.claim_chat_postprocess(integer) to service_role;

create or replace function public.ack_chat_postprocess(p_msg_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_completed_at timestamptz;
  v_dead_lettered_at timestamptz;
  v_archived boolean := false;
begin
  select request_id, postprocess_completed_at, postprocess_dead_lettered_at
    into v_request_id, v_completed_at, v_dead_lettered_at
    from public.chat_request_results
   where queue_message_id = p_msg_id
   for update;
  if v_request_id is null then
    return pg_catalog.jsonb_build_object(
      'acked', false, 'idempotent', false, 'deadLettered', false
    );
  end if;
  if v_dead_lettered_at is not null then
    return pg_catalog.jsonb_build_object(
      'acked', false, 'idempotent', true, 'deadLettered', true
    );
  end if;
  if v_completed_at is not null then
    return pg_catalog.jsonb_build_object(
      'acked', true, 'idempotent', true, 'deadLettered', false
    );
  end if;

  select pgmq.archive('chat_postprocess', p_msg_id) into v_archived;
  if not coalesce(v_archived, false) then
    return pg_catalog.jsonb_build_object(
      'acked', false, 'idempotent', false, 'deadLettered', false
    );
  end if;
  update public.chat_request_results
     set postprocess_completed_at = pg_catalog.clock_timestamp(),
         postprocess_last_error_class = null,
         postprocess_dead_lettered_at = null,
         postprocess_dead_letter_reason = null,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = v_request_id;
  return pg_catalog.jsonb_build_object(
    'acked', true, 'idempotent', false, 'deadLettered', false
  );
end;
$$;

revoke all on function public.ack_chat_postprocess(bigint)
  from public, anon, authenticated;
grant execute on function public.ack_chat_postprocess(bigint) to service_role;

create or replace function public.fail_chat_postprocess(
  p_msg_id bigint,
  p_error_class text,
  p_retry_delay_seconds integer default 60
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_completed_at timestamptz;
  v_dead_lettered_at timestamptz;
  v_attempts integer;
  v_next_attempts integer;
  v_error_class text := pg_catalog.left(
    coalesce(
      nullif(pg_catalog.btrim(p_error_class), ''),
      'postprocess_error'
    ),
    120
  );
  v_delay integer := greatest(
    1, least(coalesce(p_retry_delay_seconds, 60), 3600)
  );
  v_retry_at timestamptz;
  v_changed boolean := false;
begin
  select request_id,
         postprocess_completed_at,
         postprocess_dead_lettered_at,
         postprocess_attempts
    into v_request_id, v_completed_at, v_dead_lettered_at, v_attempts
    from public.chat_request_results
   where queue_message_id = p_msg_id
   for update;
  if v_request_id is null then
    return pg_catalog.jsonb_build_object(
      'failed', false, 'idempotent', false, 'deadLettered', false
    );
  end if;
  if v_completed_at is not null then
    return pg_catalog.jsonb_build_object(
      'failed', false, 'idempotent', true, 'deadLettered', false
    );
  end if;
  if v_dead_lettered_at is not null then
    return pg_catalog.jsonb_build_object(
      'failed', true,
      'idempotent', true,
      'deadLettered', true,
      'attempts', v_attempts
    );
  end if;

  v_next_attempts := coalesce(v_attempts, 0) + 1;
  if v_next_attempts >= 12 then
    select pgmq.archive('chat_postprocess', p_msg_id) into v_changed;
    if not coalesce(v_changed, false) then
      return pg_catalog.jsonb_build_object(
        'failed', false,
        'idempotent', false,
        'deadLettered', false,
        'attempts', v_attempts
      );
    end if;

    update public.chat_request_results
       set postprocess_attempts = v_next_attempts,
           postprocess_last_error_class = v_error_class,
           postprocess_available_at = pg_catalog.clock_timestamp(),
           postprocess_dead_lettered_at = pg_catalog.clock_timestamp(),
           postprocess_dead_letter_reason = v_error_class,
           updated_at = pg_catalog.clock_timestamp()
     where request_id = v_request_id;
    return pg_catalog.jsonb_build_object(
      'failed', true,
      'idempotent', false,
      'deadLettered', true,
      'attempts', v_next_attempts
    );
  end if;

  update pgmq.q_chat_postprocess
     set vt = pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => v_delay)
   where msg_id = p_msg_id;
  v_changed := found;
  if not coalesce(v_changed, false) then
    return pg_catalog.jsonb_build_object(
      'failed', false,
      'idempotent', false,
      'deadLettered', false,
      'attempts', v_attempts
    );
  end if;
  v_retry_at := pg_catalog.clock_timestamp()
    + pg_catalog.make_interval(secs => v_delay);
  update public.chat_request_results
     set postprocess_attempts = v_next_attempts,
         postprocess_last_error_class = v_error_class,
         postprocess_available_at = v_retry_at,
         updated_at = pg_catalog.clock_timestamp()
   where request_id = v_request_id;
  return pg_catalog.jsonb_build_object(
    'failed', true,
    'idempotent', false,
    'deadLettered', false,
    'attempts', v_next_attempts,
    'retryAt', v_retry_at
  );
end;
$$;

revoke all on function public.fail_chat_postprocess(bigint, text, integer)
  from public, anon, authenticated;
grant execute on function public.fail_chat_postprocess(bigint, text, integer)
  to service_role;

create or replace function private.dispatch_chat_postprocess_worker()
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_worker_url text;
  v_worker_token text;
  v_vercel_bypass text;
  v_cleanup jsonb;
  v_request_id bigint;
begin
  select ds.decrypted_secret
    into v_worker_url
    from vault.decrypted_secrets ds
   where ds.name = 'snapbot_chat_postprocess_worker_url';

  select ds.decrypted_secret
    into v_worker_token
    from vault.decrypted_secrets ds
   where ds.name = 'snapbot_chat_postprocess_worker_token';

  select ds.decrypted_secret
    into v_vercel_bypass
    from vault.decrypted_secrets ds
   where ds.name = 'snapbot_chat_postprocess_vercel_bypass';

  if v_worker_url is null
     or v_worker_token is null
     or v_vercel_bypass is null then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_cron_not_configured';
  end if;

  v_cleanup := private.refund_expired_chat_reservations_global(100);

  select net.http_post(
    url := v_worker_url,
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_worker_token,
      'x-vercel-protection-bypass', v_vercel_bypass
    ),
    body := pg_catalog.jsonb_build_object(
      'source', 'supabase_cron'
    ),
    timeout_milliseconds := 55000
  )
  into v_request_id;

  insert into private.chat_postprocess_http_dispatches (
    request_id,
    expired_reservations_refunded,
    credits_refunded
  ) values (
    v_request_id,
    coalesce((v_cleanup->>'expiredReservations')::integer, 0),
    coalesce((v_cleanup->>'refundedCredits')::numeric, 0)
  )
  on conflict (request_id) do nothing;

  -- Bound operational history without scanning it on every minute-long tick.
  if extract(minute from pg_catalog.clock_timestamp())::integer = 0 then
    delete from private.chat_postprocess_http_dispatches
     where dispatched_at < pg_catalog.clock_timestamp() - interval '7 days';

    delete from cron.job_run_details
     where jobid in (
       select j.jobid
         from cron.job j
        where j.jobname = 'snapbot-chat-postprocess-every-minute'
     )
       and end_time < pg_catalog.clock_timestamp() - interval '7 days';
  end if;

  return v_request_id;
end;
$$;

revoke all on function private.dispatch_chat_postprocess_worker()
  from public, anon, authenticated, service_role;

drop function if exists public.configure_chat_postprocess_cron(text, text);

create or replace function public.configure_chat_postprocess_cron(
  p_worker_base_url text,
  p_worker_token text,
  p_vercel_protection_bypass text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_base_url text;
  v_url_secret_id uuid;
  v_token_secret_id uuid;
  v_bypass_secret_id uuid;
  v_job_id bigint;
  v_conflicting_owner text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('snapbot_chat_postprocess_cron', 0)
  );

  v_base_url := private.normalized_exact_origin(p_worker_base_url);
  if v_base_url is null
     or v_base_url !~ '^https://[a-z0-9](?:[a-z0-9-]*[a-z0-9])?[.]vercel[.]app$' then
    raise exception using
      errcode = '22023',
      message = 'invalid_chat_postprocess_worker_origin';
  end if;

  if p_worker_token is null
     or pg_catalog.length(p_worker_token) < 32
     or pg_catalog.length(p_worker_token) > 512
     or p_worker_token ~ '[[:cntrl:][:space:]]' then
    raise exception using
      errcode = '22023',
      message = 'invalid_chat_postprocess_worker_token';
  end if;

  if p_vercel_protection_bypass is null
     or pg_catalog.length(p_vercel_protection_bypass) < 32
     or pg_catalog.length(p_vercel_protection_bypass) > 512
     or p_vercel_protection_bypass ~ '[[:cntrl:][:space:]]'
     or p_vercel_protection_bypass = p_worker_token then
    raise exception using
      errcode = '22023',
      message = 'invalid_chat_postprocess_vercel_bypass';
  end if;

  select j.username
    into v_conflicting_owner
    from cron.job j
   where j.jobname = 'snapbot-chat-postprocess-every-minute'
     and j.username <> current_user
   limit 1;

  if v_conflicting_owner is not null then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_cron_owner_conflict';
  end if;

  select s.id
    into v_bypass_secret_id
    from vault.secrets s
   where s.name = 'snapbot_chat_postprocess_vercel_bypass';

  if v_bypass_secret_id is null then
    select vault.create_secret(
      p_vercel_protection_bypass,
      'snapbot_chat_postprocess_vercel_bypass',
      'Vercel Protection Bypass for Automation for the candidate worker'
    ) into v_bypass_secret_id;
  else
    perform vault.update_secret(
      v_bypass_secret_id,
      p_vercel_protection_bypass,
      'snapbot_chat_postprocess_vercel_bypass',
      'Vercel Protection Bypass for Automation for the candidate worker'
    );
  end if;

  select s.id
    into v_url_secret_id
    from vault.secrets s
   where s.name = 'snapbot_chat_postprocess_worker_url';

  if v_url_secret_id is null then
    select vault.create_secret(
      v_base_url || '/api/internal/chat-postprocess',
      'snapbot_chat_postprocess_worker_url',
      'Candidate preview chat post-processing worker URL'
    ) into v_url_secret_id;
  else
    perform vault.update_secret(
      v_url_secret_id,
      v_base_url || '/api/internal/chat-postprocess',
      'snapbot_chat_postprocess_worker_url',
      'Candidate preview chat post-processing worker URL'
    );
  end if;

  select s.id
    into v_token_secret_id
    from vault.secrets s
   where s.name = 'snapbot_chat_postprocess_worker_token';

  if v_token_secret_id is null then
    select vault.create_secret(
      p_worker_token,
      'snapbot_chat_postprocess_worker_token',
      'Bearer token for the candidate preview chat post-processing worker'
    ) into v_token_secret_id;
  else
    perform vault.update_secret(
      v_token_secret_id,
      p_worker_token,
      'snapbot_chat_postprocess_worker_token',
      'Bearer token for the candidate preview chat post-processing worker'
    );
  end if;

  select cron.schedule(
    'snapbot-chat-postprocess-every-minute',
    '* * * * *',
    'select private.dispatch_chat_postprocess_worker();'
  ) into v_job_id;
  perform cron.alter_job(v_job_id, active := true);

  return pg_catalog.jsonb_build_object(
    'configured', true,
    'jobId', v_job_id,
    'jobName', 'snapbot-chat-postprocess-every-minute',
    'schedule', '* * * * *',
    'secretsStoredInVault', 3
  );
end;
$$;

revoke all on function public.configure_chat_postprocess_cron(text, text, text)
  from public, anon, authenticated;
grant execute on function public.configure_chat_postprocess_cron(text, text, text)
  to service_role;

create or replace function public.disable_chat_postprocess_cron(
  p_delete_secrets boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_job_id bigint;
  v_removed boolean := false;
  v_deleted_secrets integer := 0;
  v_has_conflicting_owner boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('snapbot_chat_postprocess_cron', 0)
  );

  select exists(
    select 1
      from cron.job j
     where j.jobname = 'snapbot-chat-postprocess-every-minute'
       and j.username <> current_user
  ) into v_has_conflicting_owner;

  if v_has_conflicting_owner then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_cron_owner_conflict';
  end if;

  select j.jobid
    into v_job_id
    from cron.job j
   where j.jobname = 'snapbot-chat-postprocess-every-minute'
     and j.username = current_user;

  if v_job_id is not null then
    select cron.unschedule(v_job_id) into v_removed;
  end if;

  if coalesce(p_delete_secrets, false) then
    delete from vault.secrets
     where name in (
       'snapbot_chat_postprocess_worker_url',
       'snapbot_chat_postprocess_worker_token',
       'snapbot_chat_postprocess_vercel_bypass'
     );
    get diagnostics v_deleted_secrets = row_count;
  end if;

  return pg_catalog.jsonb_build_object(
    'configured', false,
    'jobRemoved', coalesce(v_removed, false),
    'vaultSecretsDeleted', v_deleted_secrets
  );
end;
$$;

revoke all on function public.disable_chat_postprocess_cron(boolean)
  from public, anon, authenticated;
grant execute on function public.disable_chat_postprocess_cron(boolean)
  to service_role;

create or replace function public.get_chat_postprocess_cron_status()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_job record;
  v_last_run record;
  v_last_dispatch record;
  v_secret_count integer;
  v_configured_at timestamptz;
  v_http_state text;
  v_expired_reservation_backlog bigint;
  v_pending_postprocess bigint;
  v_dead_letter_count bigint;
  v_oldest_dead_letter timestamptz;
  v_latest_dead_letter timestamptz;
begin
  select j.jobid, j.jobname, j.schedule, j.command, j.active
    into v_job
    from cron.job j
   where j.jobname = 'snapbot-chat-postprocess-every-minute'
     and j.username = current_user;

  select d.status, d.start_time, d.end_time
    into v_last_run
    from cron.job_run_details d
   where d.jobid = v_job.jobid
   order by d.start_time desc
   limit 1;

  select d.dispatched_at,
         d.expired_reservations_refunded,
         d.credits_refunded,
         r.status_code,
         r.timed_out,
         (r.error_msg is not null) as network_error
    into v_last_dispatch
    from private.chat_postprocess_http_dispatches d
    left join net._http_response r on r.id = d.request_id
   order by d.dispatched_at desc
   limit 1;

  select pg_catalog.count(*)::integer, pg_catalog.max(s.updated_at)
    into v_secret_count, v_configured_at
    from vault.secrets s
   where s.name in (
     'snapbot_chat_postprocess_worker_url',
     'snapbot_chat_postprocess_worker_token',
     'snapbot_chat_postprocess_vercel_bypass'
   );

  select pg_catalog.count(*)
    into v_expired_reservation_backlog
    from public.chat_request_reservations r
   where r.status = 'reserved'
     and r.expires_at <= pg_catalog.clock_timestamp();

  select pg_catalog.count(*) filter (
           where r.postprocess_completed_at is null
             and r.postprocess_dead_lettered_at is null
         ),
         pg_catalog.count(*) filter (
           where r.postprocess_dead_lettered_at is not null
         ),
         pg_catalog.min(r.postprocess_dead_lettered_at),
         pg_catalog.max(r.postprocess_dead_lettered_at)
    into v_pending_postprocess,
         v_dead_letter_count,
         v_oldest_dead_letter,
         v_latest_dead_letter
    from public.chat_request_results r;

  if v_secret_count <> 3 then
    v_http_state := 'not_configured';
  elsif v_last_dispatch.dispatched_at is null
        or v_last_dispatch.dispatched_at < v_configured_at then
    v_http_state := 'awaiting_dispatch';
  elsif coalesce(v_last_dispatch.timed_out, false) then
    v_http_state := 'timeout';
  elsif coalesce(v_last_dispatch.network_error, false) then
    v_http_state := 'network_error';
  elsif v_last_dispatch.status_code between 200 and 299 then
    v_http_state := 'succeeded';
  elsif v_last_dispatch.status_code is not null then
    v_http_state := 'http_error';
  elsif v_last_dispatch.dispatched_at < pg_catalog.clock_timestamp() - interval '2 minutes' then
    v_http_state := 'response_missing';
  else
    v_http_state := 'pending';
  end if;

  return pg_catalog.jsonb_build_object(
    'configured', v_job.jobid is not null
      and v_job.active
      and v_job.schedule = '* * * * *'
      and v_job.command = 'select private.dispatch_chat_postprocess_worker();'
      and v_secret_count = 3,
    'configuredAt', v_configured_at,
    'job', case when v_job.jobid is null then null else
      pg_catalog.jsonb_build_object(
        'jobId', v_job.jobid,
        'jobName', v_job.jobname,
        'schedule', v_job.schedule,
        'active', v_job.active
      ) end,
    'vaultSecretsPresent', v_secret_count,
    'reservationCleanup', pg_catalog.jsonb_build_object(
      'batchSize', 100,
      'expiredBacklog', v_expired_reservation_backlog
    ),
    'postprocessQueue', pg_catalog.jsonb_build_object(
      'maxAttempts', 12,
      'pendingResults', v_pending_postprocess,
      'deadLetters', pg_catalog.jsonb_build_object(
        'count', v_dead_letter_count,
        'oldestAt', v_oldest_dead_letter,
        'latestAt', v_latest_dead_letter
      )
    ),
    'lastCronRun', case when v_last_run.start_time is null then null else
      pg_catalog.jsonb_build_object(
        'status', v_last_run.status,
        'startedAt', v_last_run.start_time,
        'endedAt', v_last_run.end_time
      ) end,
    'lastHttpDispatch', case when v_last_dispatch.dispatched_at is null then null else
      pg_catalog.jsonb_build_object(
        'state', v_http_state,
        'statusCode', v_last_dispatch.status_code,
        'dispatchedAt', v_last_dispatch.dispatched_at,
        'expiredReservationsRefunded',
          v_last_dispatch.expired_reservations_refunded,
        'creditsRefunded', v_last_dispatch.credits_refunded
      ) end
  );
end;
$$;

revoke all on function public.get_chat_postprocess_cron_status()
  from public, anon, authenticated;
grant execute on function public.get_chat_postprocess_cron_status()
  to service_role;
