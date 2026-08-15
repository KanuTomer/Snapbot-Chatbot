-- Agency white-label branding on widget embed

alter table public.widget_settings
  add column if not exists show_powered_by boolean not null default false,
  add column if not exists powered_by_text text,
  add column if not exists powered_by_url text;

create or replace function public.get_widget_public_config(
  p_organization_id uuid,
  p_widget_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings_row record;
  faq_items jsonb;
begin
  if not public.verify_widget_key(p_organization_id, p_widget_key) then
    return null;
  end if;

  select
    ws.title,
    ws.theme,
    ws.icon_preset,
    ws.icon_url,
    ws.welcome_message,
    ws.show_powered_by,
    ws.powered_by_text,
    ws.powered_by_url
  into settings_row
  from public.widget_settings ws
  where ws.organization_id = p_organization_id;

  if not found then
    settings_row.title := 'Chat with us';
    settings_row.theme := 'light';
    settings_row.icon_preset := 'chat_bubble';
    settings_row.icon_url := null;
    settings_row.welcome_message := null;
    settings_row.show_powered_by := false;
    settings_row.powered_by_text := null;
    settings_row.powered_by_url := null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('question', sub.question, 'answer', sub.answer)
      order by sub.sort_order asc
    ),
    '[]'::jsonb
  )
  into faq_items
  from (
    select f.question, f.answer, f.sort_order
    from public.faqs f
    inner join public.faq_sets fs on fs.id = f.faq_set_id
    where fs.organization_id = p_organization_id
      and fs.status = 'published'
      and fs.generation_status = 'completed'
    order by f.sort_order asc
    limit 3
  ) sub;

  return jsonb_build_object(
    'title', settings_row.title,
    'theme', settings_row.theme,
    'iconPreset', settings_row.icon_preset,
    'iconUrl', settings_row.icon_url,
    'welcomeMessage', settings_row.welcome_message,
    'showPoweredBy', settings_row.show_powered_by,
    'poweredByText', settings_row.powered_by_text,
    'poweredByUrl', settings_row.powered_by_url,
    'suggestedFaqs', coalesce(faq_items, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_widget_public_config(uuid, text) to anon, authenticated;
