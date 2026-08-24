-- New registrations receive the free_trial plan. Make that plan BYOK so each
-- new user must configure a validated Gemini key before using protected app
-- surfaces. Existing managed/agency/BYOK plan rows and subscriptions are not
-- reassigned by this migration.
update public.plans
set allow_custom_api = true,
    allow_managed_api = false,
    updated_at = pg_catalog.clock_timestamp()
where slug = 'free_trial';

do $$
begin
  if not exists (
    select 1
    from public.plans
    where slug = 'free_trial'
      and allow_custom_api is true
      and allow_managed_api is false
  ) then
    raise exception 'free_trial_byok_configuration_failed';
  end if;
end;
$$;
