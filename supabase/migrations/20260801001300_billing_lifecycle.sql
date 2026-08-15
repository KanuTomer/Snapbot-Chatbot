-- Billing lifecycle: webhook idempotency, subscription period, Razorpay plan linkage

create table if not exists public.webhook_events (
  id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.subscriptions
  add column if not exists billing_period_start timestamptz,
  add column if not exists auto_renew boolean not null default true,
  add column if not exists grace_ends_at timestamptz;

alter table public.plans
  add column if not exists razorpay_plan_id text;

create index if not exists subscriptions_expires_at_idx on public.subscriptions(expires_at);
create index if not exists subscriptions_grace_ends_at_idx on public.subscriptions(grace_ends_at);

alter table public.webhook_events enable row level security;

create policy "Admins read webhook events"
  on public.webhook_events for select
  using (public.is_platform_admin());
