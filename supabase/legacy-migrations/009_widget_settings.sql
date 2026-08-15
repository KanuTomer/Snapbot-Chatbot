-- Widget appearance and chat model settings (1:1 with organizations)

create table if not exists public.widget_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  title text not null default 'Chat with us',
  theme text not null default 'light',
  icon_preset text not null default 'chat_bubble',
  icon_url text,
  chat_model text not null default 'gemini-2.5-flash',
  welcome_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.widget_settings enable row level security;

create policy "Org members can read widget settings"
  on public.widget_settings for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = widget_settings.organization_id
        and om.user_id = auth.uid()
    )
  );

create policy "Org owners and admins can insert widget settings"
  on public.widget_settings for insert
  with check (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = widget_settings.organization_id
        and om.user_id = auth.uid()
        and om.role in ('owner', 'admin')
    )
  );

create policy "Org owners and admins can update widget settings"
  on public.widget_settings for update
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = widget_settings.organization_id
        and om.user_id = auth.uid()
        and om.role in ('owner', 'admin')
    )
  );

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

  select ws.title, ws.theme, ws.icon_preset, ws.icon_url, ws.welcome_message
  into settings_row
  from public.widget_settings ws
  where ws.organization_id = p_organization_id;

  if not found then
    settings_row.title := 'Chat with us';
    settings_row.theme := 'light';
    settings_row.icon_preset := 'chat_bubble';
    settings_row.icon_url := null;
    settings_row.welcome_message := null;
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
    'suggestedFaqs', coalesce(faq_items, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_widget_public_config(uuid, text) to anon, authenticated;

insert into storage.buckets (id, name, public)
values ('widget-icons', 'widget-icons', true)
on conflict (id) do nothing;

create policy "Public read widget icons"
  on storage.objects for select
  using (bucket_id = 'widget-icons');

create policy "Org admins can upload widget icons"
  on storage.objects for insert
  with check (
    bucket_id = 'widget-icons'
    and auth.role() = 'authenticated'
  );

create policy "Org admins can update widget icons"
  on storage.objects for update
  using (
    bucket_id = 'widget-icons'
    and auth.role() = 'authenticated'
  );

create policy "Org admins can delete widget icons"
  on storage.objects for delete
  using (
    bucket_id = 'widget-icons'
    and auth.role() = 'authenticated'
  );
