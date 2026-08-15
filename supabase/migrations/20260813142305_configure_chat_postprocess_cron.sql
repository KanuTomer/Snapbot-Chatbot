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
  dispatched_at timestamptz not null default pg_catalog.clock_timestamp()
);
revoke all on table private.chat_postprocess_http_dispatches
  from public, anon, authenticated, service_role;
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

  if v_worker_url is null or v_worker_token is null then
    raise exception using
      errcode = '55000',
      message = 'chat_postprocess_cron_not_configured';
  end if;

  select net.http_post(
    url := v_worker_url,
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_worker_token
    ),
    body := pg_catalog.jsonb_build_object(
      'source', 'supabase_cron'
    ),
    timeout_milliseconds := 55000
  )
  into v_request_id;

  insert into private.chat_postprocess_http_dispatches (request_id)
  values (v_request_id)
  on conflict (request_id) do nothing;

  delete from private.chat_postprocess_http_dispatches
   where dispatched_at < pg_catalog.clock_timestamp() - interval '7 days';

  delete from cron.job_run_details
   where jobid in (
     select j.jobid
       from cron.job j
      where j.jobname = 'snapbot-chat-postprocess-every-minute'
   )
     and end_time < pg_catalog.clock_timestamp() - interval '7 days';

  return v_request_id;
end;
$$;
revoke all on function private.dispatch_chat_postprocess_worker()
  from public, anon, authenticated, service_role;
create or replace function public.configure_chat_postprocess_cron(
  p_worker_base_url text,
  p_worker_token text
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

  return pg_catalog.jsonb_build_object(
    'configured', true,
    'jobId', v_job_id,
    'jobName', 'snapbot-chat-postprocess-every-minute',
    'schedule', '* * * * *',
    'secretsStoredInVault', 2
  );
end;
$$;
revoke all on function public.configure_chat_postprocess_cron(text, text)
  from public, anon, authenticated;
grant execute on function public.configure_chat_postprocess_cron(text, text)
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
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('snapbot_chat_postprocess_cron', 0)
  );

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
       'snapbot_chat_postprocess_worker_token'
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
  v_http_state text;
begin
  select j.jobid, j.jobname, j.schedule, j.active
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
         r.status_code,
         r.timed_out,
         (r.error_msg is not null) as network_error
    into v_last_dispatch
    from private.chat_postprocess_http_dispatches d
    left join net._http_response r on r.id = d.request_id
   order by d.dispatched_at desc
   limit 1;

  if v_last_dispatch.dispatched_at is null then
    v_http_state := 'never_dispatched';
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

  select pg_catalog.count(*)::integer
    into v_secret_count
    from vault.secrets s
   where s.name in (
     'snapbot_chat_postprocess_worker_url',
     'snapbot_chat_postprocess_worker_token'
   );

  return pg_catalog.jsonb_build_object(
    'configured', v_job.jobid is not null and v_secret_count = 2,
    'job', case when v_job.jobid is null then null else
      pg_catalog.jsonb_build_object(
        'jobId', v_job.jobid,
        'jobName', v_job.jobname,
        'schedule', v_job.schedule,
        'active', v_job.active
      ) end,
    'vaultSecretsPresent', v_secret_count,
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
        'dispatchedAt', v_last_dispatch.dispatched_at
      ) end
  );
end;
$$;
revoke all on function public.get_chat_postprocess_cron_status()
  from public, anon, authenticated;
grant execute on function public.get_chat_postprocess_cron_status()
  to service_role;
