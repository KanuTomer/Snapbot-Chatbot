-- Widget customization: custom colors, model/theme/icon migrations

alter table public.widget_settings
  add column if not exists custom_colors jsonb;

update public.widget_settings
set chat_model = 'gemini-2.5-flash'
where chat_model in ('gemini-2.0-flash', 'gemini-2.5-pro');

update public.widget_settings
set theme = 'light'
where theme = 'auto';

update public.widget_settings
set icon_preset = 'robot'
where icon_preset = 'chat_bubble';
