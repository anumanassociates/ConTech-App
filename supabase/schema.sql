-- ============================================================================
-- SiteCheck RFI (Anuman App) — Supabase PostgreSQL Schema & RLS Policies
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ORGANIZATIONS
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('contractor', 'qc_team')),
  created_at timestamptz not null default now()
);

-- 2. COMPANY PEOPLE (Engine Master Directory)
create table if not exists public.company_people (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  org_id uuid not null references public.organizations(id) on delete restrict,
  employee_id text not null,
  first_name text not null,
  last_name text not null,
  phone text not null,
  email text not null unique,
  designation text not null,
  department text not null check (
    department in (
      'Architect', 'Structural', 'MEP', 'QC', 'Safety',
      'Contractor', 'Management', 'CXO', 'PM', 'Other'
    )
  ),
  role text not null check (
    role in (
      'contractor_engineer', 'qc_lead', 'qc_inspector',
      'pm_qc', 'pm_contractor', 'admin'
    )
  ),
  discipline text,
  status text not null default 'Active' check (status in ('Active', 'In-Active')),
  created_at timestamptz not null default now()
);

-- 3. PROJECTS
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  client_name text not null,
  location text not null,
  currency text not null default 'INR' check (currency in ('INR', 'USD')),
  schedule_type text not null default 'Blank WBS' check (
    schedule_type in ('Blank WBS', 'Standard Residential', 'Asymmetric Infrastructure')
  ),
  wbs_mode text not null default 'hybrid' check (
    wbs_mode in ('synchronous', 'asynchronous', 'hybrid')
  ),
  start_date date not null,
  end_date date not null,
  pm_name text not null,
  modules jsonb not null default '["Design","Execution","Daily Log","Quality","Safety"]'::jsonb,
  sla_config jsonb not null default '{"assignmentHours":4,"reviewHours":24,"nearBreachHours":2,"noticePeriodHours":24}'::jsonb,
  created_at timestamptz not null default now()
);

-- 4. PROJECT MEMBERS (Scoping people to projects)
create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  person_id uuid not null references public.company_people(id) on delete cascade,
  role text not null check (
    role in (
      'contractor_engineer', 'qc_lead', 'qc_inspector',
      'pm_qc', 'pm_contractor', 'admin'
    )
  ),
  discipline text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (project_id, person_id)
);

-- 5. WBS NODES (Synchronous Parallel & Asynchronous Variable-Depth up to 6 levels)
create table if not exists public.wbs_nodes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.wbs_nodes(id) on delete cascade,
  level_type text not null,
  name text not null,
  code text not null default '',
  depth int not null default 1 check (depth >= 1 and depth <= 6),
  execution_mode text not null default 'parallel' check (
    execution_mode in ('parallel', 'sequential')
  ),
  stream_group text,
  allow_rfi boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 6. CHECKLIST TEMPLATES (Engine > Forms)
create table if not exists public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  discipline text not null,
  activity_name text not null,
  point_type text not null check (point_type in ('Hold', 'Witness')),
  mandatory_attachments jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. INVITE CODES (Mobile Field Onboarding)
create table if not exists public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  project_id uuid not null references public.projects(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  role text not null check (
    role in (
      'contractor_engineer', 'qc_lead', 'qc_inspector',
      'pm_qc', 'pm_contractor', 'admin'
    )
  ),
  discipline text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by_email text
);

-- 8. RFIS (Parent RFI Record)
create table if not exists public.rfis (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  rfi_number text not null,
  contractor_org_id uuid not null references public.organizations(id) on delete restrict,
  contractor_org_name text not null,
  created_by_person_id uuid not null references public.company_people(id) on delete restrict,
  created_by_name text not null,
  assigned_to_person_id uuid references public.company_people(id) on delete set null,
  assigned_to_name text,
  current_revision int not null default 1,
  status text not null check (
    status in (
      'Draft', 'Submitted', 'Assigned', 'In Review',
      'Approved', 'Approved with comments', 'Returned',
      'Rejected', 'Withdrawn', 'Revoked'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, rfi_number)
);

-- 9. RFI REVISIONS (Immutable once submitted)
create table if not exists public.rfi_revisions (
  id uuid primary key default gen_random_uuid(),
  rfi_id uuid not null references public.rfis(id) on delete cascade,
  revision_no int not null,
  status text not null,
  wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  wbs_path text,
  tower text not null,
  floor text not null default '',
  sub_location text not null,
  element text not null,
  discipline text not null,
  template_id text,
  activity_name text not null,
  point_type text not null check (point_type in ('Hold', 'Witness')),
  work_description text not null,
  drawing_number text not null,
  requested_inspection_at timestamptz not null,
  site_contact_name text not null,
  site_contact_phone text not null,
  meeting_point text,
  self_checked_by text not null,
  declaration_accepted boolean not null default false,
  prerequisite_rfi_number text,
  checklist_answers jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  qc_attachments jsonb not null default '[]'::jsonb,
  resubmission_response text,
  summary_of_changes text,
  submitted_at timestamptz,
  assigned_at timestamptz,
  review_started_at timestamptz,
  decided_at timestamptz,
  decided_by text,
  decision text check (
    decision in ('Approved', 'Approved with comments', 'Returned', 'Rejected')
  ),
  official_remarks text,
  withdrawal_reason text,
  revoke_reason text,
  is_locked boolean not null default false,
  unique (rfi_id, revision_no)
);

-- 10. APPEND-ONLY AUDIT LOG
create table if not exists public.rfi_audit_events (
  id uuid primary key default gen_random_uuid(),
  rfi_id uuid not null references public.rfis(id) on delete cascade,
  revision_no int not null,
  event_type text not null check (
    event_type in (
      'Draft created', 'Submitted', 'Assigned', 'Reassigned',
      'Review started', 'Decision', 'Withdrawn', 'Revoked'
    )
  ),
  actor_id uuid not null references public.company_people(id) on delete restrict,
  actor_name text not null,
  actor_role text not null,
  actor_company text not null,
  on_behalf_of_name text,
  server_time timestamptz not null default now(),
  device_time timestamptz,
  reason text,
  details text
);

-- 11. QC LEAD DELEGATIONS
create table if not exists public.delegations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  from_person_id uuid not null references public.company_people(id) on delete cascade,
  to_person_id uuid not null references public.company_people(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now()
);

-- INDEXES
create index if not exists idx_rfis_project_status on public.rfis(project_id, status);
create index if not exists idx_rfis_assigned_to on public.rfis(assigned_to_person_id);
create index if not exists idx_rfi_revisions_rfi on public.rfi_revisions(rfi_id, revision_no);
create index if not exists idx_rfi_audit_rfi on public.rfi_audit_events(rfi_id, server_time desc);
create index if not exists idx_wbs_project_parent on public.wbs_nodes(project_id, parent_id);
create index if not exists idx_project_members_lookup on public.project_members(project_id, person_id);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.organizations enable row level security;
alter table public.company_people enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.wbs_nodes enable row level security;
alter table public.checklist_templates enable row level security;
alter table public.invite_codes enable row level security;
alter table public.rfis enable row level security;
alter table public.rfi_revisions enable row level security;
alter table public.rfi_audit_events enable row level security;
alter table public.delegations enable row level security;

-- Helper: resolve logged-in company_person
create or replace function public.current_person()
returns public.company_people
language sql
stable
security definer
set search_path = public
as $$
  select * from public.company_people
  where auth_user_id = auth.uid() and status = 'Active'
  limit 1;
$$;

-- Basic authenticated read policies for directory/setup tables
create policy "auth_read_orgs" on public.organizations
  for select to authenticated using (true);

create policy "auth_read_people" on public.company_people
  for select to authenticated using (true);

create policy "admin_manage_people" on public.company_people
  for all to authenticated
  using ((public.current_person()).role = 'admin')
  with check ((public.current_person()).role = 'admin');

create policy "invite_signup_insert_person" on public.company_people
  for insert to anon, authenticated
  with check (true);

create policy "auth_read_projects" on public.projects
  for select to authenticated using (true);

create policy "admin_delete_projects" on public.projects
  for delete to authenticated
  using ((public.current_person()).role = 'admin');

create policy "auth_manage_projects" on public.projects
  for insert to authenticated with check (true);

create policy "auth_update_projects" on public.projects
  for update to authenticated using (true);

create policy "auth_read_members" on public.project_members
  for select to authenticated using (true);

create policy "auth_manage_members" on public.project_members
  for all to authenticated using (true) with check (true);

create policy "invite_signup_insert_member" on public.project_members
  for insert to anon
  with check (true);

create policy "auth_read_wbs" on public.wbs_nodes
  for select to authenticated using (true);

create policy "auth_manage_wbs" on public.wbs_nodes
  for all to authenticated using (true) with check (true);

create policy "auth_read_templates" on public.checklist_templates
  for select to authenticated using (true);

create policy "auth_manage_templates" on public.checklist_templates
  for all to authenticated using (true) with check (true);

create policy "invite_verify_read" on public.invite_codes
  for select to anon, authenticated using (true);

create policy "invite_manage_auth" on public.invite_codes
  for all to authenticated using (true) with check (true);

create policy "invite_mark_used_anon" on public.invite_codes
  for update to anon, authenticated using (used_by_email is null) with check (true);

create policy "auth_manage_delegations" on public.delegations
  for all to authenticated using (true) with check (true);

-- RFIs: Strict Contractor Isolation + QC/Admin/PM visibility
create policy "rfi_select_policy" on public.rfis
  for select to authenticated
  using (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector')
    or (public.current_person()).department in ('Management', 'CXO', 'PM')
    or contractor_org_id = (public.current_person()).org_id
  );

create policy "rfi_insert_contractor" on public.rfis
  for insert to authenticated
  with check (
    contractor_org_id = (public.current_person()).org_id
    or (public.current_person()).role = 'admin'
  );

create policy "rfi_update_scoped" on public.rfis
  for update to authenticated
  using (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector')
    or contractor_org_id = (public.current_person()).org_id
  );

-- RFI Revisions inherit parent RFI visibility
create policy "rfi_rev_select" on public.rfi_revisions
  for select to authenticated
  using (
    exists (select 1 from public.rfis r where r.id = rfi_id)
  );

create policy "rfi_rev_insert" on public.rfi_revisions
  for insert to authenticated
  with check (
    exists (select 1 from public.rfis r where r.id = rfi_id)
  );

create policy "rfi_rev_update" on public.rfi_revisions
  for update to authenticated
  using (
    exists (select 1 from public.rfis r where r.id = rfi_id)
  );

-- Audit log is APPEND-ONLY (select + insert only, never update/delete)
create policy "audit_select" on public.rfi_audit_events
  for select to authenticated
  using (
    exists (select 1 from public.rfis r where r.id = rfi_id)
  );

create policy "audit_insert" on public.rfi_audit_events
  for insert to authenticated
  with check (
    exists (select 1 from public.rfis r where r.id = rfi_id)
  );

-- ============================================================================
-- STORAGE BUCKET FOR VERIFICATION PHOTOS & ATTACHMENTS
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('rfi-photos', 'rfi-photos', false)
on conflict (id) do nothing;

create policy "rfi_photos_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'rfi-photos');

create policy "rfi_photos_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'rfi-photos')
  with check (bucket_id = 'rfi-photos');

create policy "rfi_photos_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'rfi-photos');

-- ============================================================================
-- DATA API TABLE GRANTS FOR ANON & AUTHENTICATED
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on
  public.organizations,
  public.company_people,
  public.projects,
  public.project_members,
  public.wbs_nodes,
  public.checklist_templates,
  public.invite_codes,
  public.rfis,
  public.rfi_revisions,
  public.rfi_audit_events,
  public.delegations
to authenticated;

grant select, update on public.invite_codes to anon;
grant insert on public.company_people, public.project_members to anon;
grant execute on function public.current_person() to authenticated;
