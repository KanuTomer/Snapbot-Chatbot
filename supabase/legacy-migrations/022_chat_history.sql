-- Chat history: conversations + messages (writes via service role)

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid references public.widget_visitors (id) on delete set null,
  session_id uuid references public.widget_sessions (id) on delete set null,
  source text not null default 'widget'
    check (source in ('widget', 'dashboard', 'api')),
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  message_count int not null default 0,
  lead_score_snapshot numeric,
  sentiment_snapshot text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists chat_conversations_session_unique
  on public.chat_conversations (session_id)
  where session_id is not null;

create index if not exists chat_conversations_org_last_msg_idx
  on public.chat_conversations (organization_id, last_message_at desc);

create index if not exists chat_conversations_org_visitor_idx
  on public.chat_conversations (organization_id, visitor_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid references public.widget_visitors (id) on delete set null,
  session_id uuid references public.widget_sessions (id) on delete set null,
  message_type text not null check (message_type in ('question', 'answer')),
  content text not null,
  retrieved_chunks jsonb not null default '[]'::jsonb,
  similarity double precision,
  intent text,
  lead_score_snapshot numeric,
  sentiment_snapshot text,
  response_kind text,
  language text,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_conversation_created_idx
  on public.chat_messages (conversation_id, created_at);

create index if not exists chat_messages_org_created_idx
  on public.chat_messages (organization_id, created_at desc);

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

create policy "Org members can read chat conversations"
  on public.chat_conversations for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = chat_conversations.organization_id
        and om.user_id = auth.uid()
    )
  );

create policy "Org members can read chat messages"
  on public.chat_messages for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = chat_messages.organization_id
        and om.user_id = auth.uid()
    )
  );
