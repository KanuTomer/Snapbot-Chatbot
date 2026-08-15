-- Supabase Auth invokes this trigger after inserting auth.users. PUBLIC remains
-- revoked; only the internal Auth service may execute the profile bootstrap.
grant execute on function public.handle_new_user() to supabase_auth_admin;
