-- Enable pgvector for embedding storage and similarity search
create extension if not exists vector with schema extensions;

-- Document chunks with embeddings for RAG
create table public.document_chunks (
  id uuid default gen_random_uuid() primary key,
  organization_id uuid references public.organizations on delete cascade not null,
  imported_page_id uuid references public.imported_pages on delete cascade not null,
  import_job_id uuid references public.import_jobs on delete cascade not null,
  chunk_index integer not null,
  content text not null,
  token_count integer,
  page_title text,
  page_url text not null,
  embedding extensions.vector(768) not null,
  created_at timestamptz default now() not null,
  unique (imported_page_id, chunk_index)
);

-- Indexes
create index document_chunks_organization_id_idx on public.document_chunks (organization_id);
create index document_chunks_import_job_id_idx on public.document_chunks (import_job_id);
create index document_chunks_imported_page_id_idx on public.document_chunks (imported_page_id);
create index document_chunks_embedding_idx
  on public.document_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

-- Similarity search function
create or replace function public.match_document_chunks(
  query_embedding extensions.vector(768),
  match_organization_id uuid,
  match_count int default 5,
  match_threshold float default 0.0,
  filter_import_job_id uuid default null
)
returns table (
  id uuid,
  content text,
  chunk_index int,
  page_title text,
  page_url text,
  imported_page_id uuid,
  import_job_id uuid,
  similarity float
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    dc.id,
    dc.content,
    dc.chunk_index,
    dc.page_title,
    dc.page_url,
    dc.imported_page_id,
    dc.import_job_id,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  where dc.organization_id = match_organization_id
    and (filter_import_job_id is null or dc.import_job_id = filter_import_job_id)
    and (1 - (dc.embedding <=> query_embedding)) >= match_threshold
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

grant execute on function public.match_document_chunks to authenticated;

-- Row Level Security
alter table public.document_chunks enable row level security;

create policy "Members can view organization document chunks"
  on public.document_chunks for select
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = document_chunks.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can insert organization document chunks"
  on public.document_chunks for insert
  with check (
    exists (
      select 1 from public.organization_members
      where organization_id = document_chunks.organization_id
        and user_id = auth.uid()
    )
  );

create policy "Members can delete organization document chunks"
  on public.document_chunks for delete
  using (
    exists (
      select 1 from public.organization_members
      where organization_id = document_chunks.organization_id
        and user_id = auth.uid()
    )
  );
