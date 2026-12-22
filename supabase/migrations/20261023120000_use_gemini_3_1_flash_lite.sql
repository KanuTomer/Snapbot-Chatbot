-- Platform chat moves to Vertex AI on Gemini 3.1 Flash-Lite, run at the
-- MINIMAL thinking level for the lowest reply latency. Customer BYOK model
-- choices are left as they are.
insert into public.system_settings (key, value)
values ('default_ai_model', '"gemini-3.1-flash-lite"'::jsonb)
on conflict (key) do update
set value = excluded.value,
    updated_at = now();

alter table public.widget_settings
  alter column chat_model set default 'gemini-3.1-flash-lite';

update public.widget_settings
set chat_model = 'gemini-3.1-flash-lite',
    updated_at = now()
where chat_model = 'gemini-3.5-flash-lite';
