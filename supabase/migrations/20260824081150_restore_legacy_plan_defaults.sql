-- Restore the legacy product plan split. Free Trial and Growth Managed use the
-- platform Gemini key, while Growth BYOK uses a validated per-user Gemini key.
-- This migration changes plan configuration only; it does not reassign any
-- existing subscription.
update public.plans
set allow_custom_api = false,
    allow_managed_api = true,
    updated_at = pg_catalog.clock_timestamp()
where slug = 'free_trial';

do $$
begin
  if not exists (
    select 1
    from public.plans
    where slug = 'free_trial'
      and allow_custom_api is false
      and allow_managed_api is true
  ) then
    raise exception 'free_trial_legacy_configuration_failed';
  end if;
end;
$$;
