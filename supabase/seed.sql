-- Synthetic development-only data. Never replace this with production exports.
-- This placeholder Auth user anchors relational test data but intentionally
-- has no password. Create login-capable users through the Auth Admin API.

insert into auth.users (
  id, email, raw_app_meta_data, raw_user_meta_data
) values (
  '10000000-0000-4000-8000-000000000001',
  'snapbot.dev@example.com',
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"SnapBot Developer"}'::jsonb
) on conflict (id) do nothing;

update public.profiles
set full_name = 'SnapBot Developer', platform_role = 'admin'
where id = '10000000-0000-4000-8000-000000000001';

insert into public.organizations (id, name, slug, widget_key)
values (
  '20000000-0000-4000-8000-000000000001',
  'LitmusTest Synthetic',
  'litmustest-synthetic',
  'wk_dev_snapbot_synthetic_only'
) on conflict (id) do nothing;

insert into public.organization_members (organization_id, user_id, role)
values (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'owner'
) on conflict (organization_id, user_id) do nothing;

insert into public.subscriptions (
  id, user_id, plan_id, status, starts_at, expires_at,
  billing_period_start, credits_remaining
)
select
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  p.id, 'active', now(), now() + interval '1 year',
  date_trunc('month', now()), 5000
from public.plans p
where p.slug = 'growth_byok'
on conflict (id) do nothing;

insert into public.widget_settings (
  organization_id, title, theme, icon_preset, chat_model,
  welcome_message, show_powered_by
) values (
  '20000000-0000-4000-8000-000000000001',
  'LitmusTest AI', 'light', 'robot', 'gemini-3.5-flash-lite',
  'Hi! Ask me about evidence-based hiring and structured AI interviews.',
  false
) on conflict (organization_id) do update set
  title = excluded.title,
  welcome_message = excluded.welcome_message;

insert into public.import_jobs (
  id, organization_id, user_id, source_url, status,
  page_count, completed_at
) values (
  '40000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'https://synthetic.example.test/litmustest',
  'completed', 3, now()
) on conflict (id) do nothing;

insert into public.imported_pages (id, import_job_id, title, url, markdown_content)
values
  (
    '50000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    'Structured AI Interviews',
    'https://synthetic.example.test/litmustest/interviews',
    '# Structured AI Interviews\n\nLitmusTest Synthetic uses consistent, role-specific questions and evidence-backed scoring to help hiring teams compare candidates fairly. Recruiters retain final decision authority.'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000001',
    'High-volume Hiring',
    'https://synthetic.example.test/litmustest/high-volume',
    '# High-volume Hiring\n\nThe platform supports parallel candidate screening, structured evaluations, and recruiter review workflows for engineering, campus, and customer-support hiring.'
  ),
  (
    '50000000-0000-4000-8000-000000000003',
    '40000000-0000-4000-8000-000000000001',
    'Responsible Use',
    'https://synthetic.example.test/litmustest/responsible-use',
    '# Responsible Use\n\nThe synthetic product does not promise bias-free decisions. Teams should audit rubrics, review evidence, monitor outcomes, and keep humans responsible for hiring decisions.'
  )
on conflict (id) do nothing;

-- The application re-index flow creates Gemini embeddings for these pages after
-- a development Gemini key is validated. No fake or production embeddings are seeded.
