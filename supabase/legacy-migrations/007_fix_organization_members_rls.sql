-- Fix infinite recursion in organization_members RLS policies.
-- Policies that subquery organization_members from within organization_members
-- cause PostgreSQL to detect infinite recursion. Use SECURITY DEFINER helpers instead.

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

-- organization_members: drop self-referential policies
drop policy if exists "Members can view organization members" on public.organization_members;
drop policy if exists "Owners and admins can update members" on public.organization_members;
drop policy if exists "Owners can delete members" on public.organization_members;

create policy "Members can view organization members"
  on public.organization_members for select
  using (public.is_organization_member(organization_id));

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

-- organizations: use same helpers to avoid indirect recursion via subqueries
drop policy if exists "Members can view their organizations" on public.organizations;
drop policy if exists "Owners and admins can update organizations" on public.organizations;

create policy "Members can view their organizations"
  on public.organizations for select
  using (public.is_organization_member(id));

create policy "Owners and admins can update organizations"
  on public.organizations for update
  using (
    public.has_organization_role(
      id,
      array['owner', 'admin']::public.organization_role[]
    )
  );
