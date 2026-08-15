-- Additive conversation orchestration state on visitor_profiles

alter table public.visitor_profiles
  add column if not exists pending_intent jsonb,
  add column if not exists conversation_language text,
  add column if not exists conversation_stage text,
  add column if not exists qualification_ignored_count int not null default 0;

comment on column public.visitor_profiles.pending_intent is
  'Rich pending Quick Question: {field, question, askedAt, attempts, ignoredCount, source, expiresAt}';
comment on column public.visitor_profiles.conversation_stage is
  'discovery | technical_discussion | pricing | qualification | closing';
