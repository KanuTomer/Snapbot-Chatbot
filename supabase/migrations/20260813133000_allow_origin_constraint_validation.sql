-- CHECK constraints run as the caller. Permit only schema lookup plus execution
-- of the pure approved-origin validator; all mutating private helpers remain
-- inaccessible to API roles.
grant usage on schema private to authenticated, service_role;
revoke create on schema private from authenticated, service_role;

grant execute on function private.widget_origin_patterns_valid(text[])
  to authenticated, service_role;
