-- Ops / production: run OUTSIDE a transaction (CREATE INDEX CONCURRENTLY requirement).
-- Supabase SQL editor: run this statement alone, not inside a multi-statement transaction block.
-- Local/dev transactional migrators may use the non-concurrent variant below instead.

create index concurrently if not exists chat_messages_org_response_kind_created_idx
  on public.chat_messages (organization_id, response_kind, created_at desc);

-- Fallback if CONCURRENTLY is unsupported in your runner:
-- create index if not exists chat_messages_org_response_kind_created_idx
--   on public.chat_messages (organization_id, response_kind, created_at desc);
