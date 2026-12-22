-- Code review SB-006: incrementUsage read the usage row and wrote all six
-- counters back, so concurrent increments overwrote each other and the first
-- insert of a period could race. Increment one counter in a single upsert,
-- the same way complete_chat_request already counts chat usage.

create or replace function public.increment_usage(
  p_user_id uuid,
  p_period text,
  p_field text,
  p_amount numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_period is null or p_amount is null
     or p_field is null
     or p_field not in (
       'messages_used', 'credits_used', 'pages_indexed',
       'crawls_used', 'resyncs_used', 'faq_generations_used'
     ) then
    raise exception 'invalid_usage_increment';
  end if;

  insert into public.usage_tracking (
    user_id, period, messages_used, credits_used, pages_indexed,
    crawls_used, resyncs_used, faq_generations_used
  ) values (
    p_user_id,
    p_period,
    case when p_field = 'messages_used' then p_amount::integer else 0 end,
    case when p_field = 'credits_used' then p_amount else 0 end,
    case when p_field = 'pages_indexed' then p_amount::integer else 0 end,
    case when p_field = 'crawls_used' then p_amount::integer else 0 end,
    case when p_field = 'resyncs_used' then p_amount::integer else 0 end,
    case when p_field = 'faq_generations_used' then p_amount::integer else 0 end
  )
  on conflict (user_id, period) do update set
    messages_used = public.usage_tracking.messages_used + excluded.messages_used,
    credits_used = public.usage_tracking.credits_used + excluded.credits_used,
    pages_indexed = public.usage_tracking.pages_indexed + excluded.pages_indexed,
    crawls_used = public.usage_tracking.crawls_used + excluded.crawls_used,
    resyncs_used = public.usage_tracking.resyncs_used + excluded.resyncs_used,
    faq_generations_used =
      public.usage_tracking.faq_generations_used + excluded.faq_generations_used,
    updated_at = pg_catalog.clock_timestamp();
end;
$$;

revoke all on function public.increment_usage(uuid, text, text, numeric)
  from public, anon, authenticated;
grant execute on function public.increment_usage(uuid, text, text, numeric)
  to service_role;
