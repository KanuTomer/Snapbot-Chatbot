-- LeadMaster Phase 1 foundation tables + columns
-- Apply in Supabase SQL editor / migration runner.

-- Phone E.164 on visitor profiles
alter table public.visitor_profiles
  add column if not exists phone_e164 text;

create index if not exists visitor_profiles_org_phone_e164_idx
  on public.visitor_profiles (organization_id, phone_e164)
  where phone_e164 is not null;

-- RAG retrieval audit trail
create table if not exists public.chunk_retrieval_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  chunk_id uuid not null references public.document_chunks (id) on delete cascade,
  page_id uuid not null references public.imported_pages (id) on delete cascade,
  message_id uuid references public.chat_messages (id) on delete set null,
  similarity numeric,
  was_cited boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists chunk_retrieval_logs_org_page_idx
  on public.chunk_retrieval_logs (organization_id, page_id);
create index if not exists chunk_retrieval_logs_org_chunk_idx
  on public.chunk_retrieval_logs (organization_id, chunk_id);
create index if not exists chunk_retrieval_logs_org_created_idx
  on public.chunk_retrieval_logs (organization_id, created_at desc);

alter table public.chunk_retrieval_logs enable row level security;

create policy "Org members can read chunk retrieval logs"
  on public.chunk_retrieval_logs for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = chunk_retrieval_logs.organization_id
        and om.user_id = auth.uid()
    )
  );

-- Shared Postgres answer cache (pre-compose RAG only)
create table if not exists public.chat_answer_cache (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  question_hash text not null,
  fingerprint text not null,
  answer text not null,
  citations jsonb not null default '[]'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create unique index if not exists chat_answer_cache_org_hash_fp_uidx
  on public.chat_answer_cache (organization_id, question_hash, fingerprint);

create index if not exists chat_answer_cache_expires_idx
  on public.chat_answer_cache (expires_at);

alter table public.chat_answer_cache enable row level security;

-- Members should not need browser access; deny by default (service role bypasses RLS).
-- Optional read for debugging by org members:
create policy "Org members can read answer cache"
  on public.chat_answer_cache for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = chat_answer_cache.organization_id
        and om.user_id = auth.uid()
    )
  );
