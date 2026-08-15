-- API rate limit sliding-window buckets

create table if not exists public.api_rate_limit_buckets (
  bucket_key text primary key,
  window_start timestamptz not null,
  request_count int not null default 0
);

create index if not exists api_rate_limit_buckets_window_idx
  on public.api_rate_limit_buckets (window_start);

alter table public.api_rate_limit_buckets enable row level security;
revoke all on public.api_rate_limit_buckets from anon, authenticated;

create or replace function public.increment_rate_limit_bucket(
  p_bucket_key text,
  p_window_seconds int,
  p_limit int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window_start timestamptz;
  v_count int;
  v_retry int;
begin
  select window_start, request_count
  into v_window_start, v_count
  from public.api_rate_limit_buckets
  where bucket_key = p_bucket_key
  for update;

  if not found
    or v_window_start + make_interval(secs => p_window_seconds) <= v_now
  then
    insert into public.api_rate_limit_buckets (bucket_key, window_start, request_count)
    values (p_bucket_key, v_now, 1)
    on conflict (bucket_key) do update
      set window_start = excluded.window_start,
          request_count = 1;

    return jsonb_build_object(
      'allowed', true,
      'remaining', greatest(0, p_limit - 1),
      'retry_after_seconds', 0
    );
  end if;

  if v_count >= p_limit then
    v_retry := greatest(
      1,
      ceil(
        extract(
          epoch from (
            v_window_start + make_interval(secs => p_window_seconds) - v_now
          )
        )
      )::int
    );

    return jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'retry_after_seconds', v_retry
    );
  end if;

  update public.api_rate_limit_buckets
  set request_count = request_count + 1
  where bucket_key = p_bucket_key;

  return jsonb_build_object(
    'allowed', true,
    'remaining', greatest(0, p_limit - v_count - 1),
    'retry_after_seconds', 0
  );
end;
$$;

create or replace function public.cleanup_rate_limit_buckets(p_older_than_hours int default 24)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from public.api_rate_limit_buckets
  where window_start < now() - make_interval(hours => p_older_than_hours);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
