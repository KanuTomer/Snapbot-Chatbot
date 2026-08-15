-- Additive GeoIP columns for widget visitors and session snapshots

alter table public.widget_visitors
  add column if not exists ip_address text,
  add column if not exists country text,
  add column if not exists region text,
  add column if not exists city text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists geo_timezone text,
  add column if not exists isp text,
  add column if not exists asn text,
  add column if not exists is_proxy boolean not null default false,
  add column if not exists is_vpn boolean not null default false,
  add column if not exists geo_looked_up_at timestamptz;

alter table public.widget_sessions
  add column if not exists ip_address text,
  add column if not exists country text,
  add column if not exists region text,
  add column if not exists city text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists geo_timezone text,
  add column if not exists isp text,
  add column if not exists asn text,
  add column if not exists is_proxy boolean not null default false,
  add column if not exists is_vpn boolean not null default false;

create index if not exists widget_sessions_org_country_idx
  on public.widget_sessions (organization_id, country)
  where country is not null;

create index if not exists widget_sessions_org_city_idx
  on public.widget_sessions (organization_id, city)
  where city is not null;

create index if not exists widget_sessions_org_lat_lng_idx
  on public.widget_sessions (organization_id, latitude, longitude)
  where latitude is not null and longitude is not null;
