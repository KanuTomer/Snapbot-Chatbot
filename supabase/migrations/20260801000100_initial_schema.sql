-- Profiles (extends auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  avatar_url text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Organization role enum
create type public.organization_role as enum ('owner', 'admin', 'member');

-- Organizations
create table public.organizations (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  slug text not null unique,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Organization members
create table public.organization_members (
  id uuid default gen_random_uuid() primary key,
  organization_id uuid references public.organizations on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  role public.organization_role default 'member' not null,
  created_at timestamptz default now() not null,
  unique (organization_id, user_id)
);

-- Indexes
create index organization_members_user_id_idx on public.organization_members (user_id);
create index organization_members_org_id_idx on public.organization_members (organization_id);
create index organizations_slug_idx on public.organizations (slug);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- RLS helper functions (SECURITY DEFINER avoids policy recursion)
create or replace function public.is_organization_member(org_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.has_organization_role(
  org_id uuid,
  allowed_roles public.organization_role[]
)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org_id
      and user_id = auth.uid()
      and role = any(allowed_roles)
  );
$$;

-- Atomically create organization + owner (bypasses RLS chicken-and-egg on insert return)
create or replace function public.create_organization(org_name text, org_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_org_id uuid;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.organizations (name, slug)
  values (org_name, org_slug)
  returning id into new_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (new_org_id, uid, 'owner');

  return new_org_id;
end;
$$;

grant execute on function public.create_organization(text, text) to authenticated;

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;

-- Profiles policies
create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Organizations policies
create policy "Members can view their organizations"
  on public.organizations for select
  using (public.is_organization_member(id));

create policy "Authenticated users can create organizations"
  on public.organizations for insert
  with check (auth.role() = 'authenticated');

create policy "Owners and admins can update organizations"
  on public.organizations for update
  using (
    public.has_organization_role(
      id,
      array['owner', 'admin']::public.organization_role[]
    )
  );

-- Organization members policies
create policy "Members can view organization members"
  on public.organization_members for select
  using (public.is_organization_member(organization_id));

create policy "Authenticated users can join as member"
  on public.organization_members for insert
  with check (auth.uid() = user_id);

create policy "Owners and admins can update members"
  on public.organization_members for update
  using (
    public.has_organization_role(
      organization_id,
      array['owner', 'admin']::public.organization_role[]
    )
  );

create policy "Owners can delete members"
  on public.organization_members for delete
  using (
    public.has_organization_role(
      organization_id,
      array['owner']::public.organization_role[]
    )
  );
