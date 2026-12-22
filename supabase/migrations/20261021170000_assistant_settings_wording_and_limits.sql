-- More assistant behaviour becomes editable: reply wording, buying-intent
-- terms, the persona line, contact-ask limits and retrieval tuning.
--
-- Null or '{}' means "use the code default", so the defaults stay in one
-- place (application code) and every existing chat behaves as before.
-- private.load_assistant_settings returns whole rows, so the new columns reach
-- the prepare RPC payload without any function change.

alter table public.platform_assistant_settings
  add column persona text check (char_length(persona) <= 300),
  add column messages jsonb not null default '{}'::jsonb check (
    pg_catalog.jsonb_typeof(messages) = 'object'
    and pg_catalog.pg_column_size(messages) <= 65536
  ),
  add column buying_intent_terms text[] check (
    buying_intent_terms is null or cardinality(buying_intent_terms) between 1 and 200
  ),
  add column contact_ask_skip_first_reply boolean not null default true,
  add column contact_ask_max_per_chat smallint not null default 1
    check (contact_ask_max_per_chat between 1 and 3),
  add column retrieval_chunk_limit smallint not null default 5
    check (retrieval_chunk_limit between 3 and 8),
  add column retrieval_similarity_threshold numeric(3, 2) not null default 0.50
    check (retrieval_similarity_threshold between 0.30 and 0.70);

alter table public.organization_assistant_settings
  add column persona text check (char_length(persona) <= 300),
  add column messages jsonb not null default '{}'::jsonb check (
    pg_catalog.jsonb_typeof(messages) = 'object'
    and pg_catalog.pg_column_size(messages) <= 65536
  );
