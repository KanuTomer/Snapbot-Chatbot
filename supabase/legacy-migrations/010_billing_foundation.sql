-- Billing, subscriptions, credits, and admin foundation

create type public.platform_role as enum ('user', 'admin');
create type public.subscription_status as enum (
  'trialing', 'active', 'past_due', 'cancelled', 'expired'
);
create type public.api_provider as enum ('gemini', 'firecrawl');
create type public.payment_status as enum ('pending', 'captured', 'failed', 'refunded');

alter table public.profiles
  add column if not exists platform_role public.platform_role not null default 'user',
  add column if not exists razorpay_customer_id text,
  add column if not exists suspended_at timestamptz;

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  price_inr integer not null default 0,
  billing_interval text not null default 'month',
  credits_monthly integer not null default 0,
  max_chatbots integer not null default 1,
  max_websites integer not null default 1,
  max_pages integer not null default 100,
  max_messages integer not null default 1000,
  max_resyncs integer not null default 1,
  max_faq_generations integer not null default 1,
  allow_custom_api boolean not null default false,
  allow_managed_api boolean not null default true,
  allow_white_label boolean not null default false,
  allow_api_access boolean not null default false,
  max_team_members integer not null default 1,
  trial_days integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status public.subscription_status not null default 'trialing',
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  trial_ends_at timestamptz,
  razorpay_subscription_id text,
  razorpay_plan_id text,
  credits_remaining numeric(12, 2) not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_user_id_idx on public.subscriptions(user_id);
create index subscriptions_status_idx on public.subscriptions(status);

create table public.usage_tracking (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  period text not null,
  messages_used integer not null default 0,
  credits_used numeric(12, 2) not null default 0,
  pages_indexed integer not null default 0,
  crawls_used integer not null default 0,
  resyncs_used integer not null default 0,
  faq_generations_used integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period)
);

create table public.user_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider public.api_provider not null,
  encrypted_key text not null,
  key_hint text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

create table public.provider_configs (
  id uuid primary key default gen_random_uuid(),
  provider public.api_provider not null unique,
  encrypted_key text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12, 2) not null,
  balance_after numeric(12, 2) not null,
  reason text not null,
  organization_id uuid references public.organizations(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index credit_transactions_user_id_idx on public.credit_transactions(user_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  razorpay_invoice_id text,
  razorpay_payment_id text,
  amount_inr integer not null,
  status public.payment_status not null default 'pending',
  description text,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  invoice_id uuid references public.invoices(id) on delete set null,
  razorpay_payment_id text,
  razorpay_order_id text,
  amount_inr integer not null,
  status public.payment_status not null default 'pending',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.system_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Platform admin helper
create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and platform_role = 'admin'
  );
$$;

-- Seed plans
insert into public.plans (
  slug, name, price_inr, credits_monthly,
  max_chatbots, max_websites, max_pages, max_messages, max_resyncs, max_faq_generations,
  allow_custom_api, allow_managed_api, allow_white_label, allow_api_access, max_team_members, trial_days
) values
  ('free_trial', 'Free Trial', 0, 100, 1, 1, 5, 100, 1, 1, false, true, false, false, 1, 3),
  ('starter_byok', 'Starter BYOK', 39900, 1000, 1, 1, 500, 3000, 2, 10, true, false, false, false, 1, 0),
  ('growth_byok', 'Growth BYOK', 99900, 5000, 5, 5, 5000, 15000, 10, 50, true, false, false, false, 3, 0),
  ('starter_managed', 'Starter Managed', 129900, 1000, 1, 1, 500, 2000, 2, 10, false, true, false, false, 1, 0),
  ('growth_managed', 'Growth Managed', 299900, 5000, 5, 5, 5000, 10000, 10, 50, false, true, false, false, 3, 0),
  ('agency', 'Agency', 699900, 25000, 25, 25, 50000, 100000, 100, 200, false, true, true, true, 10, 0)
on conflict (slug) do nothing;

insert into public.system_settings (key, value) values
  ('maintenance_mode', 'false'::jsonb),
  ('trial_duration_days', '3'::jsonb),
  ('default_ai_model', '"gemini-2.5-flash"'::jsonb),
  ('support_email', '"support@snapbot.app"'::jsonb)
on conflict (key) do nothing;

-- Trial subscription for existing users without one
insert into public.subscriptions (user_id, plan_id, status, trial_ends_at, credits_remaining)
select p.id, pl.id, 'trialing', now() + interval '3 days', pl.credits_monthly
from public.profiles p
cross join public.plans pl
where pl.slug = 'free_trial'
  and not exists (select 1 from public.subscriptions s where s.user_id = p.id);

-- Auto-create trial subscription on new user signup
-- NOTE: Trial is created by the app (registerAction → createTrialSubscription).
-- The auth trigger only creates the profile to avoid signup failures from billing RLS.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

-- RLS
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_tracking enable row level security;
alter table public.user_api_keys enable row level security;
alter table public.provider_configs enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.system_settings enable row level security;

create policy "Anyone can read active plans"
  on public.plans for select using (active = true or public.is_platform_admin());

create policy "Admins manage plans"
  on public.plans for all using (public.is_platform_admin());

create policy "Users read own subscription"
  on public.subscriptions for select
  using (user_id = auth.uid() or public.is_platform_admin());

create policy "Admins manage subscriptions"
  on public.subscriptions for all using (public.is_platform_admin());

create policy "Users read own usage"
  on public.usage_tracking for select
  using (user_id = auth.uid() or public.is_platform_admin());

create policy "Users read own api keys"
  on public.user_api_keys for select using (user_id = auth.uid() or public.is_platform_admin());

create policy "Users manage own api keys"
  on public.user_api_keys for insert with check (user_id = auth.uid());

create policy "Users update own api keys"
  on public.user_api_keys for update using (user_id = auth.uid());

create policy "Users delete own api keys"
  on public.user_api_keys for delete using (user_id = auth.uid());

create policy "Admins manage provider configs"
  on public.provider_configs for all using (public.is_platform_admin());

create policy "Users read own credit transactions"
  on public.credit_transactions for select
  using (user_id = auth.uid() or public.is_platform_admin());

create policy "Users read own invoices"
  on public.invoices for select
  using (user_id = auth.uid() or public.is_platform_admin());

create policy "Users read own payments"
  on public.payments for select
  using (user_id = auth.uid() or public.is_platform_admin());

create policy "Anyone read public system settings"
  on public.system_settings for select using (true);

create policy "Admins manage system settings"
  on public.system_settings for all using (public.is_platform_admin());

create trigger plans_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

create trigger usage_tracking_updated_at before update on public.usage_tracking
  for each row execute function public.set_updated_at();

create trigger user_api_keys_updated_at before update on public.user_api_keys
  for each row execute function public.set_updated_at();

create trigger provider_configs_updated_at before update on public.provider_configs
  for each row execute function public.set_updated_at();
