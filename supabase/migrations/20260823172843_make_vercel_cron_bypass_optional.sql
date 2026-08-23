-- Public isolated deployments authenticate the worker with CRON_SECRET alone.
-- Protected Vercel deployments may still add an independent automation bypass.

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
  v_headers jsonb;
  v_cleanup jsonb;
  v_request_id bigint;
begin
  select ds.decrypted_secret into v_worker_url
    from vault.decrypted_secrets ds
   where ds.name = 'snapbot_chat_postprocess_worker_url';

  select ds.decrypted_secret into v_worker_token
    from vault.decrypted_secrets ds
   where ds.name = 'snapbot_chat_postprocess_worker_token';

  select ds.decrypted_secret into v_vercel_bypass
    from vault.decrypted_secrets ds
   where ds.name = 'snapbot_chat_postprocess_vercel_bypass';

  if v_worker_url is null or v_worker_token is null then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_cron_not_configured';
  end if;

  v_cleanup := private.refund_expired_chat_reservations_global(100);
  v_headers := pg_catalog.jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || v_worker_token
  );
  if v_vercel_bypass is not null then
    v_headers := v_headers || pg_catalog.jsonb_build_object(
      'x-vercel-protection-bypass', v_vercel_bypass
    );
  end if;

  select net.http_post(
    url := v_worker_url,
    headers := v_headers,
    body := pg_catalog.jsonb_build_object('source', 'supabase_cron'),
    timeout_milliseconds := 55000
  ) into v_request_id;

  insert into private.chat_postprocess_http_dispatches (
    request_id,
    expired_reservations_refunded,
    credits_refunded
  ) values (
    v_request_id,
    coalesce((v_cleanup->>'expiredReservations')::integer, 0),
    coalesce((v_cleanup->>'refundedCredits')::numeric, 0)
  ) on conflict (request_id) do nothing;

  if extract(minute from pg_catalog.clock_timestamp())::integer = 0 then
    delete from private.chat_postprocess_http_dispatches
     where dispatched_at < pg_catalog.clock_timestamp() - interval '7 days';
    delete from cron.job_run_details
     where jobid in (
       select j.jobid from cron.job j
        where j.jobname = 'snapbot-chat-postprocess-every-minute'
     )
       and end_time < pg_catalog.clock_timestamp() - interval '7 days';
  end if;

  return v_request_id;
end;
$$;

revoke all on function private.dispatch_chat_postprocess_worker()
  from public, anon, authenticated, service_role;

create or replace function public.configure_chat_postprocess_cron(
  p_worker_base_url text,
  p_worker_token text,
  p_vercel_protection_bypass text default null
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

  if p_vercel_protection_bypass is not null
     and (
       pg_catalog.length(p_vercel_protection_bypass) < 32
       or pg_catalog.length(p_vercel_protection_bypass) > 512
       or p_vercel_protection_bypass ~ '[[:cntrl:][:space:]]'
       or p_vercel_protection_bypass = p_worker_token
     ) then
    raise exception using
      errcode = '22023',
      message = 'invalid_chat_postprocess_vercel_bypass';
  end if;

  select j.username into v_conflicting_owner
    from cron.job j
   where j.jobname = 'snapbot-chat-postprocess-every-minute'
     and j.username <> current_user
   limit 1;
  if v_conflicting_owner is not null then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_cron_owner_conflict';
  end if;

  select s.id into v_bypass_secret_id
    from vault.secrets s
   where s.name = 'snapbot_chat_postprocess_vercel_bypass';
  if p_vercel_protection_bypass is null then
    delete from vault.secrets
     where name = 'snapbot_chat_postprocess_vercel_bypass';
  elsif v_bypass_secret_id is null then
    select vault.create_secret(
      p_vercel_protection_bypass,
      'snapbot_chat_postprocess_vercel_bypass',
      'Optional Vercel Protection Bypass for the chat worker'
    ) into v_bypass_secret_id;
  else
    perform vault.update_secret(
      v_bypass_secret_id,
      p_vercel_protection_bypass,
      'snapbot_chat_postprocess_vercel_bypass',
      'Optional Vercel Protection Bypass for the chat worker'
    );
  end if;

  select s.id into v_url_secret_id
    from vault.secrets s
   where s.name = 'snapbot_chat_postprocess_worker_url';
  if v_url_secret_id is null then
    select vault.create_secret(
      v_base_url || '/api/internal/chat-postprocess',
      'snapbot_chat_postprocess_worker_url',
      'Chat post-processing worker URL'
    ) into v_url_secret_id;
  else
    perform vault.update_secret(
      v_url_secret_id,
      v_base_url || '/api/internal/chat-postprocess',
      'snapbot_chat_postprocess_worker_url',
      'Chat post-processing worker URL'
    );
  end if;

  select s.id into v_token_secret_id
    from vault.secrets s
   where s.name = 'snapbot_chat_postprocess_worker_token';
  if v_token_secret_id is null then
    select vault.create_secret(
      p_worker_token,
      'snapbot_chat_postprocess_worker_token',
      'Bearer token for the chat post-processing worker'
    ) into v_token_secret_id;
  else
    perform vault.update_secret(
      v_token_secret_id,
      p_worker_token,
      'snapbot_chat_postprocess_worker_token',
      'Bearer token for the chat post-processing worker'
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
    'requiredSecretsStoredInVault', 2,
    'vercelProtectionBypassConfigured',
      p_vercel_protection_bypass is not null
  );
end;
$$;

revoke all on function public.configure_chat_postprocess_cron(text, text, text)
  from public, anon, authenticated;
grant execute on function public.configure_chat_postprocess_cron(text, text, text)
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
  v_required_secret_count integer;
  v_bypass_configured boolean;
  v_configured_at timestamptz;
  v_http_state text;
  v_expired_reservation_backlog bigint;
  v_pending_postprocess bigint;
  v_dead_letter_count bigint;
  v_oldest_dead_letter timestamptz;
  v_latest_dead_letter timestamptz;
begin
  select j.jobid, j.jobname, j.schedule, j.command, j.active into v_job
    from cron.job j
   where j.jobname = 'snapbot-chat-postprocess-every-minute'
     and j.username = current_user;

  select d.status, d.start_time, d.end_time into v_last_run
    from cron.job_run_details d
   where d.jobid = v_job.jobid
   order by d.start_time desc limit 1;

  select d.dispatched_at, d.expired_reservations_refunded,
         d.credits_refunded, r.status_code, r.timed_out,
         (r.error_msg is not null) as network_error
    into v_last_dispatch
    from private.chat_postprocess_http_dispatches d
    left join net._http_response r on r.id = d.request_id
   order by d.dispatched_at desc limit 1;

  select pg_catalog.count(*)::integer, pg_catalog.max(s.updated_at)
    into v_required_secret_count, v_configured_at
    from vault.secrets s
   where s.name in (
     'snapbot_chat_postprocess_worker_url',
     'snapbot_chat_postprocess_worker_token'
   );
  select exists(
    select 1 from vault.secrets s
     where s.name = 'snapbot_chat_postprocess_vercel_bypass'
  ) into v_bypass_configured;

  select pg_catalog.count(*) into v_expired_reservation_backlog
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
    into v_pending_postprocess, v_dead_letter_count,
         v_oldest_dead_letter, v_latest_dead_letter
    from public.chat_request_results r;

  if v_required_secret_count <> 2 then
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
  elsif v_last_dispatch.dispatched_at
        < pg_catalog.clock_timestamp() - interval '2 minutes' then
    v_http_state := 'response_missing';
  else
    v_http_state := 'pending';
  end if;

  return pg_catalog.jsonb_build_object(
    'configured', v_job.jobid is not null
      and v_job.active
      and v_job.schedule = '* * * * *'
      and v_job.command = 'select private.dispatch_chat_postprocess_worker();'
      and v_required_secret_count = 2,
    'configuredAt', v_configured_at,
    'job', case when v_job.jobid is null then null else
      pg_catalog.jsonb_build_object(
        'jobId', v_job.jobid,
        'jobName', v_job.jobname,
        'schedule', v_job.schedule,
        'active', v_job.active
      ) end,
    'requiredVaultSecretsPresent', v_required_secret_count,
    'vercelProtectionBypassConfigured', v_bypass_configured,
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
