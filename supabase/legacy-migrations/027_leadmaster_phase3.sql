-- LeadMaster Phase 3: file-based KB ingestion, lead status pipeline, WhatsApp quick-connect
-- Apply in Supabase SQL editor / migration runner.

-- ============================================================================
-- 3.1 File-based KB ingestion
-- ============================================================================

alter table public.import_jobs
  add column if not exists source_type text not null default 'url'
    check (source_type in ('url', 'file')),
  add column if not exists file_path text,
  add column if not exists file_type text
    check (file_type is null or file_type in ('pdf', 'docx', 'txt')),
  add column if not exists source_key text;

create index if not exists import_jobs_org_source_key_idx
  on public.import_jobs (organization_id, source_key)
  where source_key is not null;

create index if not exists import_jobs_source_type_idx
  on public.import_jobs (source_type);

alter table public.imported_pages
  add column if not exists source_key text;

create index if not exists imported_pages_source_key_idx
  on public.imported_pages (source_key)
  where source_key is not null;

-- Private bucket for uploaded KB files (pdf/docx/txt). All reads/writes go
-- through the service role (createAdminClient) from server code, so storage
-- RLS only needs to guard against unauthenticated direct access.
insert into storage.buckets (id, name, public)
values ('kb-uploads', 'kb-uploads', false)
on conflict (id) do nothing;

create policy "Authenticated users can read kb uploads"
  on storage.objects for select
  using (bucket_id = 'kb-uploads' and auth.role() = 'authenticated');

create policy "Authenticated users can upload kb uploads"
  on storage.objects for insert
  with check (bucket_id = 'kb-uploads' and auth.role() = 'authenticated');

create policy "Authenticated users can update kb uploads"
  on storage.objects for update
  using (bucket_id = 'kb-uploads' and auth.role() = 'authenticated');

create policy "Authenticated users can delete kb uploads"
  on storage.objects for delete
  using (bucket_id = 'kb-uploads' and auth.role() = 'authenticated');

-- ============================================================================
-- 3.2 Lead status pipeline
-- ============================================================================

alter table public.visitor_profiles
  add column if not exists lead_status text not null default 'new'
    check (lead_status in ('new', 'contacted', 'whatsapp_sent', 'converted', 'lost')),
  add column if not exists lead_status_updated_at timestamptz,
  add column if not exists lead_notes text;

create index if not exists visitor_profiles_org_lead_status_idx
  on public.visitor_profiles (organization_id, lead_status);

-- ============================================================================
-- 3.3 WhatsApp quick-connect audit trail
-- Minimal notification log so WA sends are auditable ahead of Phase 4.
-- ============================================================================

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  visitor_id uuid references public.widget_visitors (id) on delete set null,
  channel text not null check (channel in ('whatsapp', 'email', 'sms')),
  status text not null default 'sent' check (status in ('sent', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists notification_logs_org_visitor_idx
  on public.notification_logs (organization_id, visitor_id, created_at desc);

alter table public.notification_logs enable row level security;

create policy "Org members can read notification logs"
  on public.notification_logs for select
  using (
    exists (
      select 1 from public.organization_members om
      where om.organization_id = notification_logs.organization_id
        and om.user_id = auth.uid()
    )
  );
