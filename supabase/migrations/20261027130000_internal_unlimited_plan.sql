-- Internal unlimited plan (27 Oct 2026). Self-hosted accounts have
-- no plan limits. Rather than rewriting the chat
-- reservation and org-creation functions, the plan's numeric limits and
-- credits are set far beyond any real use; `is_unlimited` lets the app skip
-- its own checks and hide upgrade prompts. Maintenance mode, suspension and
-- the widget rate limits still apply. Usage keeps being recorded.

alter table public.plans
  add column is_unlimited boolean not null default false;

comment on column public.plans.is_unlimited is
  'Internal accounts: no plan limits. The numeric limits are set very high so database checks also pass.';

insert into public.plans (
  slug, name, price_inr, billing_interval, credits_monthly,
  max_chatbots, max_websites, max_pages, max_messages, max_resyncs,
  max_faq_generations, max_team_members,
  allow_custom_api, allow_managed_api, allow_white_label, allow_api_access,
  trial_days, active, is_unlimited
) values (
  'internal', 'Internal', 0, 'month', 1000000000,
  1000000000, 1000000000, 1000000000, 1000000000, 1000000000,
  1000000000, 1000000000,
  false, true, true, true,
  0, true, true
)
on conflict (slug) do update set
  name = excluded.name,
  credits_monthly = excluded.credits_monthly,
  max_chatbots = excluded.max_chatbots,
  max_websites = excluded.max_websites,
  max_pages = excluded.max_pages,
  max_messages = excluded.max_messages,
  max_resyncs = excluded.max_resyncs,
  max_faq_generations = excluded.max_faq_generations,
  max_team_members = excluded.max_team_members,
  allow_custom_api = excluded.allow_custom_api,
  allow_managed_api = excluded.allow_managed_api,
  allow_white_label = excluded.allow_white_label,
  allow_api_access = excluded.allow_api_access,
  trial_days = excluded.trial_days,
  active = excluded.active,
  is_unlimited = excluded.is_unlimited,
  updated_at = now();

-- Move every existing account to it.
update public.subscriptions s
   set plan_id = (select id from public.plans where slug = 'internal'),
       status = 'active',
       trial_ends_at = null,
       expires_at = null,
       credits_remaining = 1000000000,
       updated_at = now();
