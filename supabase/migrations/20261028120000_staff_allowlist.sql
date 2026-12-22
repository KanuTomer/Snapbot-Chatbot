-- Staff allowlist (28 Oct 2026). Only people on
-- this list may use the dashboard, whatever accounts exist in auth.users.
-- Accounts are created by invitation from the Team page; there is no public
-- sign-up. Disabling keeps the row (and who did it) for the record.
--
-- The table is server-only: RLS is on with no policies. Signed-in users ask
-- about themselves through `current_staff_role()`; the Team page reads and
-- writes through the service-role client after checking the caller is an
-- active staff admin.

create table public.staff (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  role text not null default 'developer' check (role in ('admin', 'developer')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  disabled_at timestamptz,
  disabled_by uuid references auth.users(id) on delete set null
);

comment on table public.staff is
  'People allowed to use the dashboard. Matched to auth.users by lowercase email; disabled rows are kept for the record.';

alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;

-- No one is listed by default. Add the first admin after migrating, with a
-- lowercase email (see "Create the first admin" in docs/PRODUCTION.md):
--   insert into public.staff (email, role) values ('you@example.com', 'admin');

-- The signed-in user's staff role, or null when they are not listed or are
-- disabled. Reads the email from auth.users rather than the JWT so an email
-- change takes effect at once.
create function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
    from public.staff s
    join auth.users u on lower(u.email) = s.email
   where u.id = auth.uid()
     and s.disabled_at is null
$$;

revoke all on function public.current_staff_role() from public, anon;
grant execute on function public.current_staff_role() to authenticated, service_role;

-- The auth user id for an email, for the Team page (ban on disable, link an
-- existing account on invite). Service role only.
create function public.auth_user_id_for_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1
$$;

revoke all on function public.auth_user_id_for_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_for_email(text) to service_role;
