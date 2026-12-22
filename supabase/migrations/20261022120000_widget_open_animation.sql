-- How the widget panel opens and closes. 'reveal' (a soft circular reveal
-- from the launcher) is the default for new and existing widgets.
alter table public.widget_settings
  add column open_animation text not null default 'reveal'
    check (open_animation in ('reveal', 'pop', 'slide', 'fade', 'none'));
