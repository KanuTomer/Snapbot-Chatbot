-- Programmatic API tokens for agency plans

create table if not exists public.user_api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  token_hash text not null unique,
  token_prefix text not null,
  scopes text[] not null default array['read', 'chat']::text[],
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_api_tokens_user_id_idx on public.user_api_tokens (user_id);
create index if not exists user_api_tokens_token_hash_idx on public.user_api_tokens (token_hash);

alter table public.user_api_tokens enable row level security;

create policy "Users can view own API tokens"
  on public.user_api_tokens for select
  using (auth.uid() = user_id);

create policy "Users can create own API tokens"
  on public.user_api_tokens for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own API tokens"
  on public.user_api_tokens for delete
  using (auth.uid() = user_id);
