-- A project's chat model is now optional: null means "use the platform default"
-- (system_settings.default_ai_model, Admin -> AI and keys). Before this, every
-- widget_settings row was created with a model copied in, so changing the
-- default in Admin reached no project.
--
-- private.reserve_chat_request already resolves
-- coalesce(ws.chat_model, default_ai_model, ...), so no function changes.
alter table public.widget_settings
  alter column chat_model drop default,
  alter column chat_model drop not null;

-- No page lets a project pick its own model, so a row on the current default
-- only has it because it was copied in. updated_at is left alone so open
-- settings pages don't see a stale-save conflict.
update public.widget_settings
set chat_model = null
where chat_model = (
  select ss.value #>> '{}'
  from public.system_settings ss
  where ss.key = 'default_ai_model'
);
