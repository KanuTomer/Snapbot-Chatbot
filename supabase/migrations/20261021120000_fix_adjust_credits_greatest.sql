-- GREATEST is an SQL keyword, not a pg_catalog function, so the
-- schema-qualified call in 20261021090000 failed on every adjust_credits call
-- (Postgres reported that the schema-qualified greatest function does not exist).

create or replace function public.adjust_credits(
  p_user_id uuid,
  p_delta numeric,
  p_reason text,
  p_organization_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_floor_at_zero boolean default false
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
begin
  if p_user_id is null or p_delta is null then
    raise exception 'invalid_credit_adjustment';
  end if;

  update public.subscriptions
     set credits_remaining = case
           when p_floor_at_zero
             then greatest(0::numeric, credits_remaining + p_delta)
           else credits_remaining + p_delta
         end,
         updated_at = pg_catalog.clock_timestamp()
   where user_id = p_user_id
  returning credits_remaining into v_balance;

  if not found then
    raise exception 'subscription_not_found';
  end if;

  insert into public.credit_transactions (
    user_id,
    amount,
    balance_after,
    reason,
    organization_id,
    metadata
  ) values (
    p_user_id,
    p_delta,
    v_balance,
    coalesce(nullif(pg_catalog.btrim(p_reason), ''), 'adjustment'),
    p_organization_id,
    coalesce(p_metadata, '{}'::jsonb)
  );

  return v_balance;
end;
$$;

revoke all on function public.adjust_credits(uuid, numeric, text, uuid, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.adjust_credits(uuid, numeric, text, uuid, jsonb, boolean)
  to service_role;
