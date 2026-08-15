-- Optional animated text above the widget launcher icon
ALTER TABLE widget_settings
  ADD COLUMN IF NOT EXISTS launcher_hint text;
