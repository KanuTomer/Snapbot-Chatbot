-- Fix: signup was failing with "Database error saving new user" when the auth
-- trigger tried to insert into subscriptions/plans (RLS, missing tables, etc.).
-- Trial subscription is created by the app via createTrialSubscription (service role).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;
