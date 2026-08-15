create table if not exists public.qualification_turns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid references public.widget_visitors (id) on delete set null,
  session_id uuid references public.widget_sessions (id) on delete set null,
  conversation_id uuid references public.chat_conversations (id) on delete set null,
  question_message_id uuid references public.chat_messages (id) on delete set null,
  answer_message_id uuid references public.chat_messages (id) on delete set null,
  question_text text not null,
  answer_text text not null,
  intent text,
  sentiment text,
  interest_level text,
  buying_stage text,
  customer_problems jsonb not null default '[]'::jsonb,
  summary text,
  keywords jsonb not null default '[]'::jsonb,
  purchase_signals jsonb not null default '[]'::jsonb,
  enterprise_signals jsonb not null default '[]'::jsonb,
  budget_signals jsonb not null default '[]'::jsonb,
  demo_interest boolean not null default false,
  pricing_interest boolean not null default false,
  contact_sharing_detection jsonb not null default '{}'::jsonb,
  missing_lead_information jsonb not null default '[]'::jsonb,
  recommended_next_question text,
  recommended_qualification_strategy text,
  analysis_model text,
  created_at timestamptz not null default now()
);

create table if not exists public.visitor_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid not null references public.widget_visitors (id) on delete cascade,
  name text,
  email text,
  phone text,
  company text,
  country text,
  team_size text,
  budget text,
  timeline text,
  industry text,
  use_case text,
  current_solution text,
  decision_maker text,
  demo_preference text,
  last_intent text,
  last_sentiment text,
  last_buying_stage text,
  last_interest_level text,
  profile_completeness int not null default 0,
  updated_from_turn_id uuid references public.qualification_turns (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint visitor_profiles_org_visitor_unique unique (organization_id, visitor_id)
);

create table if not exists public.lead_score_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid not null references public.widget_visitors (id) on delete cascade,
  session_id uuid references public.widget_sessions (id) on delete set null,
  conversation_id uuid references public.chat_conversations (id) on delete set null,
  qualification_turn_id uuid not null references public.qualification_turns (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'failed')),
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  error_message text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create table if not exists public.lead_score_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid not null references public.widget_visitors (id) on delete cascade,
  session_id uuid references public.widget_sessions (id) on delete set null,
  conversation_id uuid references public.chat_conversations (id) on delete set null,
  score int not null,
  confidence numeric not null default 0,
  lead_category text not null,
  reason text,
  positive_signals jsonb not null default '[]'::jsonb,
  negative_signals jsonb not null default '[]'::jsonb,
  missing_qualification_data jsonb not null default '[]'::jsonb,
  model_version text,
  computed_at timestamptz not null default now()
);

create index if not exists qualification_turns_org_visitor_idx
  on public.qualification_turns (organization_id, visitor_id, created_at desc);
create index if not exists visitor_profiles_org_visitor_idx
  on public.visitor_profiles (organization_id, visitor_id);
create index if not exists lead_score_jobs_pending_idx
  on public.lead_score_jobs (status, run_after);
create index if not exists lead_score_results_org_visitor_idx
  on public.lead_score_results (organization_id, visitor_id, computed_at desc);
create index if not exists lead_score_results_org_category_idx
  on public.lead_score_results (organization_id, lead_category, computed_at desc);

alter table public.qualification_turns enable row level security;
alter table public.visitor_profiles enable row level security;
alter table public.lead_score_jobs enable row level security;
alter table public.lead_score_results enable row level security;

create policy "Org members can read qualification turns"
  on public.qualification_turns for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = qualification_turns.organization_id
        and om.user_id = auth.uid()
    )
  );

create policy "Org members can read visitor profiles"
  on public.visitor_profiles for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = visitor_profiles.organization_id
        and om.user_id = auth.uid()
    )
  );

create policy "Org members can read lead score jobs"
  on public.lead_score_jobs for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = lead_score_jobs.organization_id
        and om.user_id = auth.uid()
    )
  );

create policy "Org members can read lead score results"
  on public.lead_score_results for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = lead_score_results.organization_id
        and om.user_id = auth.uid()
    )
  );
