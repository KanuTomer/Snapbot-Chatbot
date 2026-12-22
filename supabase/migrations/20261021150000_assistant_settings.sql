-- Assistant behaviour settings at two levels:
--   * platform_assistant_settings: one row of sitewide reply style defaults,
--     edited by platform admins.
--   * organization_assistant_settings: per-org overrides (null = inherit).
-- Both are loaded inside the existing prepare RPCs, so chat makes no extra
-- round trip. Fixed safety and grounding rules stay in application code.

create table public.platform_assistant_settings (
  id boolean primary key default true check (id),
  short_max_sentences smallint not null default 3 check (short_max_sentences between 1 and 6),
  short_max_words smallint not null default 60 check (short_max_words between 30 and 200),
  detailed_max_sentences smallint not null default 6 check (detailed_max_sentences between 1 and 12),
  detailed_max_words smallint not null default 150 check (detailed_max_words between 30 and 400),
  max_bullets smallint not null default 4 check (max_bullets between 0 and 8),
  max_output_tokens smallint not null default 400 check (max_output_tokens between 200 and 1200),
  style_rules text[] not null default array[
    'When the visitor states a requirement (load, seats, range, size), recommend only options whose figures in the sources meet it, and say why; if none do, say so',
    'If asked about a brand, product or feature the business does not offer, but the sources show what it does offer, treat the question as answerable: say it is not offered and suggest the closest alternative from the sources',
    'When the visitor asks where a place is or how to get there, and the sources include its map link, add it as a markdown link such as [Open in Google Maps](URL)'
  ]::text[] check (cardinality(style_rules) <= 10),
  updated_at timestamptz not null default now()
);

insert into public.platform_assistant_settings (id) values (true)
on conflict (id) do nothing;

alter table public.platform_assistant_settings enable row level security;

create policy "Platform admins read assistant settings"
  on public.platform_assistant_settings for select
  using (public.is_platform_admin());

create policy "Platform admins update assistant settings"
  on public.platform_assistant_settings for update
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

revoke all on public.platform_assistant_settings from anon;

create table public.organization_assistant_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  business_description text check (char_length(business_description) <= 500),
  assistant_instructions text check (char_length(assistant_instructions) <= 1000),
  reply_length text check (reply_length in ('short', 'detailed')),
  contact_ask_policy text check (contact_ask_policy in ('buying_intent', 'never', 'after_turns')),
  contact_ask_after_turns smallint check (contact_ask_after_turns between 1 and 10),
  contact_fields text[] check (
    contact_fields is null
    or (cardinality(contact_fields) between 1 and 2
        and contact_fields <@ array['phone', 'email']::text[])
  ),
  extra_intent_keywords text[] check (
    extra_intent_keywords is null or cardinality(extra_intent_keywords) <= 30
  ),
  product_terms text[] check (product_terms is null or cardinality(product_terms) <= 30),
  allowed_languages text[] check (
    allowed_languages is null
    or (cardinality(allowed_languages) between 1 and 3
        and allowed_languages <@ array['en', 'hi', 'hinglish']::text[])
  ),
  default_language text check (default_language in ('en', 'hi', 'hinglish')),
  primary_phone text check (char_length(primary_phone) <= 30),
  primary_email text check (char_length(primary_email) <= 254),
  updated_at timestamptz not null default now()
);

alter table public.organization_assistant_settings enable row level security;

create policy "Org members read assistant settings"
  on public.organization_assistant_settings for select
  using (public.is_organization_member(organization_id));

create policy "Org owners and admins insert assistant settings"
  on public.organization_assistant_settings for insert
  with check (
    public.has_organization_role(
      organization_id, array['owner', 'admin']::public.organization_role[]
    )
  );

create policy "Org owners and admins update assistant settings"
  on public.organization_assistant_settings for update
  using (
    public.has_organization_role(
      organization_id, array['owner', 'admin']::public.organization_role[]
    )
  )
  with check (
    public.has_organization_role(
      organization_id, array['owner', 'admin']::public.organization_role[]
    )
  );

revoke all on public.organization_assistant_settings from anon;

create or replace function private.load_assistant_settings(p_organization_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'platform',
    (select pg_catalog.to_jsonb(p) - 'id' - 'updated_at'
       from public.platform_assistant_settings p
      where p.id),
    'organization',
    (select pg_catalog.to_jsonb(o) - 'organization_id' - 'updated_at'
       from public.organization_assistant_settings o
      where o.organization_id = p_organization_id)
  );
$$;

revoke all on function private.load_assistant_settings(uuid)
  from public, anon, authenticated, service_role;

-- Keep the established preparation implementations intact and wrap them with
-- the settings read, the same way current-chat memory was added.
alter function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) rename to prepare_widget_chat_with_memory;
alter function public.prepare_widget_chat_with_memory(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) set schema private;

create or replace function public.prepare_widget_chat(
  p_request_id uuid,
  p_organization_id uuid,
  p_widget_key text,
  p_origin text,
  p_widget_key_version integer,
  p_visitor_id uuid,
  p_session_id uuid,
  p_ip_hash text,
  p_session_hash text,
  p_org_limit integer,
  p_ip_limit integer,
  p_session_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  v_result := private.prepare_widget_chat_with_memory(
    p_request_id, p_organization_id, p_widget_key, p_origin, p_widget_key_version,
    p_visitor_id, p_session_id, p_ip_hash, p_session_hash,
    p_org_limit, p_ip_limit, p_session_limit
  );
  if coalesce((v_result->>'authorized')::boolean, false)
     and coalesce((v_result->>'allowed')::boolean, false) then
    v_result := jsonb_set(
      v_result, '{assistantSettings}',
      private.load_assistant_settings(p_organization_id), true
    );
  end if;
  return v_result;
end;
$$;

revoke all on function private.prepare_widget_chat_with_memory(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) from public, anon, authenticated, service_role;
revoke all on function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.prepare_widget_chat(
  uuid, uuid, text, text, integer, uuid, uuid, text, text, integer, integer, integer
) to service_role;

-- The five-argument dashboard RPC calls the four-argument one by name, so
-- wrapping the four-argument overload covers both.
alter function public.prepare_dashboard_chat(uuid, uuid, uuid, integer)
  rename to prepare_dashboard_chat_base;
alter function public.prepare_dashboard_chat_base(uuid, uuid, uuid, integer)
  set schema private;

create or replace function public.prepare_dashboard_chat(
  p_request_id uuid,
  p_organization_id uuid,
  p_authenticated_user_id uuid,
  p_reservation_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  v_result := private.prepare_dashboard_chat_base(
    p_request_id, p_organization_id, p_authenticated_user_id, p_reservation_ttl_seconds
  );
  if coalesce((v_result->>'authorized')::boolean, false)
     and coalesce((v_result->>'allowed')::boolean, false) then
    v_result := jsonb_set(
      v_result, '{assistantSettings}',
      private.load_assistant_settings(p_organization_id), true
    );
  end if;
  return v_result;
end;
$$;

revoke all on function private.prepare_dashboard_chat_base(uuid, uuid, uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.prepare_dashboard_chat(uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.prepare_dashboard_chat(uuid, uuid, uuid, integer)
  to service_role;
