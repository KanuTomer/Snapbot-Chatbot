-- One subscription per user, and atomic credit adjustments.
--
-- Application code reads a user's subscription by user_id and assumes one row,
-- but nothing enforced it: trial creation checked for a row and then inserted
-- one, so concurrent registration and auth-callback requests could create two.
--
-- Credit top-ups and non-chat deductions read the balance and wrote back a new
-- total, which could overwrite a concurrent chat reservation's change.
-- adjust_credits changes the balance in a single UPDATE (taking the same row
-- lock as the chat billing RPCs) and writes the ledger row in the same
-- transaction.

-- Refuse to guess which billing row to keep. Resolve duplicates first:
--   select user_id, count(*) from public.subscriptions
--   group by user_id having count(*) > 1;
do $$
begin
  if exists (
    select 1
    from public.subscriptions
    group by user_id
    having count(*) > 1
  ) then
    raise exception 'duplicate_subscriptions_exist'
      using hint = 'Resolve users with more than one subscriptions row before applying this migration.';
  end if;
end;
$$;

alter table public.subscriptions
  add constraint subscriptions_user_id_key unique (user_id);

-- The unique constraint's index replaces the plain lookup index.
drop index if exists public.subscriptions_user_id_idx;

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
             then pg_catalog.greatest(0, credits_remaining + p_delta)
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
