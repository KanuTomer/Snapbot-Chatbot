-- Transaction-safe form used by the Supabase CLI migration runner.
-- The original concurrent production operation is retained in
-- supabase/legacy-migrations/026b_chat_messages_response_kind_index_concurrently.sql.
create index if not exists chat_messages_org_response_kind_created_idx
  on public.chat_messages (organization_id, response_kind, created_at desc);
