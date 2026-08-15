-- Gemini 2.5 Flash is unavailable to newly-created Gemini API users.
-- Use Google's current low-latency, cost-efficient direct chat model while
-- retaining the existing generateContent integration and streaming pipeline.
insert into public.system_settings (key, value)
values ('default_ai_model', '"gemini-3.5-flash-lite"'::jsonb)
on conflict (key) do update
set value = excluded.value,
    updated_at = now();

alter table public.widget_settings
  alter column chat_model set default 'gemini-3.5-flash-lite';

update public.widget_settings
set chat_model = 'gemini-3.5-flash-lite',
    updated_at = now()
where chat_model in ('gemini-2.5-flash', 'gemini-2.5-flash-lite');

update public.user_api_keys
set chat_model = 'gemini-3.5-flash-lite',
    updated_at = now()
where chat_model in ('gemini-2.5-flash', 'gemini-2.5-flash-lite');
