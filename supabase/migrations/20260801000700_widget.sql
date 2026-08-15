-- Widget embed key for public chatbot access
alter table public.organizations
  add column widget_key text unique;

create index organizations_widget_key_idx on public.organizations (widget_key);

-- Verify widget key without exposing org data (callable by anon)
create or replace function public.verify_widget_key(
  p_organization_id uuid,
  p_widget_key text
)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations
    where id = p_organization_id
      and widget_key = p_widget_key
      and widget_key is not null
  );
$$;

grant execute on function public.verify_widget_key to anon, authenticated;
