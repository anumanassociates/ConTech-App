-- ============================================================================
-- Migration 003: 14-Module Multi-Project-Type Suite (Pastable in Supabase SQL Editor)
-- Adds 5 Project Types, Client Role/Visibility, 386-Item Master Catalog Table,
-- Enhanced RFI Fields, and Tables + RLS for Modules 2-13 (with extra_data jsonb).
-- Safe & Idempotent to run on top of schema.sql + 002_sync_async_wbs.sql.
-- ============================================================================

-- 1. Extend Organizations, People, Members, Invite Codes for 'client' role/org
alter table public.organizations drop constraint if exists organizations_type_check;
alter table public.organizations
  add constraint organizations_type_check
  check (type in ('contractor', 'qc_team', 'client'));

alter table public.company_people drop constraint if exists company_people_role_check;
alter table public.company_people
  add constraint company_people_role_check
  check (role in ('contractor_engineer', 'qc_lead', 'qc_inspector', 'pm_qc', 'pm_contractor', 'client', 'admin'));

alter table public.project_members drop constraint if exists project_members_role_check;
alter table public.project_members
  add constraint project_members_role_check
  check (role in ('contractor_engineer', 'qc_lead', 'qc_inspector', 'pm_qc', 'pm_contractor', 'client', 'admin'));

alter table public.invite_codes drop constraint if exists invite_codes_role_check;
alter table public.invite_codes
  add constraint invite_codes_role_check
  check (role in ('contractor_engineer', 'qc_lead', 'qc_inspector', 'pm_qc', 'pm_contractor', 'client', 'admin'));

-- 2. Extend Projects with project_type & enabled_modules
alter table public.projects
  add column if not exists project_type text not null default 'commercial',
  add column if not exists enabled_modules jsonb not null default '["rfi","photos","documents","safety","contracts","quality","ipc","dpr","mpr","hindrances","manpower","schedule","mom","dashboards"]'::jsonb;

alter table public.projects drop constraint if exists projects_project_type_check;
alter table public.projects
  add constraint projects_project_type_check
  check (project_type in ('industrial', 'water', 'metro', 'infrastructure', 'commercial'));

-- 3. Project Items & Sub-Items Catalog (Module WBS / Activity / BOQ reference)
create table if not exists public.project_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  item_no int not null,
  item_name text not null,
  sub_item_no text not null,
  sub_item_name text not null,
  source text not null default 'Catalog',
  remarks text,
  created_at timestamptz not null default now()
);

-- 4. Extend RFI Revisions (Module 1 Enhancements - non-breaking)
alter table public.rfi_revisions
  add column if not exists rfi_type text not null default 'Inspection',
  add column if not exists cost_or_time_impact boolean not null default false,
  add column if not exists linked_hindrance_id uuid,
  add column if not exists linked_item_id uuid,
  add column if not exists extra_data jsonb not null default '{}'::jsonb;

alter table public.rfi_revisions drop constraint if exists rfi_revisions_rfi_type_check;
alter table public.rfi_revisions
  add constraint rfi_revisions_rfi_type_check
  check (rfi_type in ('Inspection', 'Material approval', 'Technical query', 'Drawing clarification', 'Change'));

-- 5. Module 2: Site Photographs
create table if not exists public.site_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  photo_code text not null,
  captured_at timestamptz not null default now(),
  gps_lat double precision,
  gps_lng double precision,
  location_text text not null default '',
  wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  wbs_path text not null default '',
  stage text not null default 'During' check (stage in ('Before', 'During', 'After')),
  category text not null default 'Progress' check (category in ('Progress', 'Quality', 'Safety', 'Hindrance', 'Material', 'Testing')),
  caption text not null default '',
  taken_by text not null default '',
  linked_record_type text,
  linked_record_ref text,
  is_video boolean not null default false,
  data_url text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 6. Module 3: Document Management
create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  doc_no text not null,
  title text not null,
  category text not null,
  discipline text not null default 'Civil',
  revision_no text not null default 'Rev-A',
  revision_date date,
  status text not null default 'For approval',
  submitted_by text not null default '',
  submitted_at date,
  transmittal_no text,
  review_due_date date,
  review_code text check (review_code in ('A', 'B', 'C', 'D')),
  reviewed_by text,
  reviewed_at date,
  validity_expiry_date date,
  linked_wbs_path text,
  linked_rfi_number text,
  access_permission text not null default 'Contractor' check (access_permission in ('PMC only', 'Contractor', 'Client')),
  file_name text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. Module 4: Safety Checks
create table if not exists public.safety_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  checklist_id text not null,
  record_date date not null default current_date,
  inspector_name text not null default '',
  inspector_role text not null default 'Safety Officer',
  location_text text not null default '',
  wbs_path text,
  checklist_type text not null default 'Daily site',
  observation text not null default '',
  severity text not null default 'Medium' check (severity in ('Low', 'Medium', 'High', 'Critical')),
  corrective_action text not null default '',
  responsible_person text not null default '',
  target_close_date date,
  status text not null default 'Open' check (status in ('Open', 'Closed', 'In Progress')),
  ptw_no text,
  tbt_topic text,
  tbt_attendees int default 0,
  incident_summary text,
  man_hours numeric default 0,
  lti_count int default 0,
  first_aid_count int default 0,
  induction_summary text,
  equipment_fitness_summary text,
  emergency_drill_summary text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 8. Module 5: Contracts (BOQ)
create table if not exists public.contracts_boq_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  contract_no text not null,
  contract_title text not null default '',
  agreement_date date,
  employer_name text not null default '',
  pmc_name text not null default '',
  contractor_name text not null default '',
  contract_type text not null default 'Item rate',
  contract_value numeric not null default 0,
  start_date date,
  completion_date date,
  dlp_months int default 12,
  boq_item_no text not null,
  description text not null,
  unit text not null default 'cum',
  contract_qty numeric not null default 0,
  rate numeric not null default 0,
  amount numeric not null default 0,
  revised_qty numeric,
  variation_order_no text,
  extra_item_summary text,
  escalation_clause text,
  advance_pct numeric default 0,
  retention_pct numeric default 5,
  pbg_summary text,
  ld_clause text,
  subcontractor_summary text,
  eot_summary text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 9. Module 6: Quality Check & NCR
create table if not exists public.quality_checks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  test_id text not null,
  check_date date not null default current_date,
  activity_or_material text not null,
  location_text text not null default '',
  wbs_path text,
  test_type text not null,
  applicable_standard text not null default 'IS 456',
  sample_id text not null default '',
  lab_type text not null default 'Site lab',
  result_value text not null default '',
  acceptance_criteria text not null default '',
  result_status text not null default 'Pass' check (result_status in ('Pass', 'Fail', 'Retest')),
  itp_stage text not null default 'Hold point' check (itp_stage in ('Hold point', 'Witness point', 'Review point')),
  ncr_no text,
  ncr_root_cause text,
  ncr_corrective_action text,
  ncr_closure_date date,
  material_approval_status text,
  calibration_validity date,
  verified_by text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 10. Module 7: IPC (Bills & Invoices)
create table if not exists public.ipc_bills (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  ipc_no text not null,
  bill_period_start date,
  bill_period_end date,
  bill_type text not null default 'Running' check (bill_type in ('Running', 'Final', 'Advance', 'Escalation', 'Extra item')),
  boq_item_id uuid references public.contracts_boq_items(id) on delete set null,
  boq_item_ref text not null default '',
  previous_qty numeric not null default 0,
  current_qty numeric not null default 0,
  cumulative_qty numeric not null default 0,
  rate numeric not null default 0,
  amount numeric not null default 0,
  mb_reference text,
  material_on_site_amount numeric not null default 0,
  deductions_amount numeric not null default 0,
  deductions_notes text,
  gst_invoice_no text,
  gstin text,
  net_payable_amount numeric not null default 0,
  pmc_certified_at date,
  client_approved_at date,
  payment_received_at date,
  utr_number text,
  cumulative_billed_pct numeric not null default 0,
  status text not null default 'Draft' check (status in ('Draft', 'Submitted', 'Certified', 'Client Approved', 'Paid')),
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 11. Module 8: DPR (Daily Progress Report)
create table if not exists public.dpr_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  report_date date not null default current_date,
  weather text not null default 'Clear',
  work_hours_lost numeric not null default 0,
  wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  wbs_path text not null default '',
  location_text text not null default '',
  qty_today numeric not null default 0,
  qty_cumulative numeric not null default 0,
  unit text not null default 'cum',
  planned_qty_today numeric not null default 0,
  manpower_summary text not null default '',
  equipment_summary text not null default '',
  material_summary text not null default '',
  tests_rfis_summary text not null default '',
  hindrances_summary text,
  safety_summary text,
  visitor_instructions text,
  next_day_plan text,
  photos_count int not null default 0,
  prepared_by text not null default '',
  verified_by text,
  status text not null default 'Submitted' check (status in ('Draft', 'Submitted', 'Verified')),
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 12. Module 9: MPR (Monthly Progress Report)
create table if not exists public.mpr_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  reporting_month text not null,
  executive_summary text not null default '',
  planned_physical_pct numeric not null default 0,
  actual_physical_pct numeric not null default 0,
  cumulative_physical_pct numeric not null default 0,
  billed_amount numeric not null default 0,
  certified_amount numeric not null default 0,
  paid_amount numeric not null default 0,
  milestones_summary text,
  schedule_variance_pct numeric not null default 0,
  delay_reasons text,
  quality_summary text,
  safety_summary text,
  manpower_equipment_summary text,
  rfi_summary text,
  hindrance_summary text,
  material_reconciliation text,
  cost_to_complete numeric not null default 0,
  three_month_lookahead text,
  risk_highlights text,
  issues_needing_client text,
  photos_count int not null default 0,
  status text not null default 'Draft' check (status in ('Draft', 'Submitted', 'Verified')),
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 13. Module 10: Hindrances
create table if not exists public.hindrances (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  hindrance_no text not null,
  raised_date date not null default current_date,
  category text not null,
  location_text text not null default '',
  wbs_path text,
  start_date date not null default current_date,
  resolution_date date,
  days_lost int not null default 0,
  responsible_party text not null default 'Third party',
  description text not null,
  critical_path_impact boolean not null default false,
  eot_or_cost_claim text,
  action_taken text,
  next_followup_date date,
  status text not null default 'Open' check (status in ('Open', 'Partly resolved', 'Resolved')),
  linked_letter_ref text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 14. Module 11: Manpower Report
create table if not exists public.manpower_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  log_date date not null default current_date,
  contractor_name text not null default '',
  category text not null default 'Skilled' check (category in ('Skilled', 'Semi-skilled', 'Unskilled', 'Staff')),
  trade text not null,
  planned_headcount int not null default 0,
  actual_headcount int not null default 0,
  location_text text not null default '',
  working_hours numeric not null default 8,
  overtime_hours numeric not null default 0,
  man_days numeric not null default 0,
  key_personnel_present text,
  compliance_expiry_summary text,
  skill_cert_summary text,
  induction_status text not null default 'Done' check (induction_status in ('Done', 'Pending')),
  productivity_summary text,
  verified_by text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 15. Module 12: Schedule of Projects
create table if not exists public.schedule_activities (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  baseline_version text not null default 'Baseline-R0',
  wbs_code text not null default '1',
  activity_id text not null,
  activity_name text not null,
  duration_days int not null default 1,
  planned_start date not null,
  planned_finish date not null,
  actual_start date,
  actual_finish date,
  predecessor_ref text,
  planned_pct numeric not null default 0,
  actual_pct numeric not null default 0,
  weightage_pct numeric not null default 0,
  is_milestone boolean not null default false,
  is_critical_path boolean not null default false,
  total_float_days int not null default 0,
  resource_loading text,
  revised_version text,
  working_calendar text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 16. Module 13: MOM (Minutes of Meeting)
create table if not exists public.mom_meetings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  mom_no text not null,
  meeting_date date not null default current_date,
  meeting_time text not null default '11:00',
  venue text not null default 'Site conference room',
  meeting_type text not null default 'Weekly progress',
  attendees text not null default '',
  agenda text not null default '',
  discussion_points text not null default '',
  decisions_taken text not null default '',
  action_items jsonb not null default '[]'::jsonb,
  carry_over_open_count int not null default 0,
  next_meeting_date date,
  distribution_list text,
  linked_refs text,
  verified_by text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_project_items_proj on public.project_items(project_id, item_no);
create index if not exists idx_site_photos_proj on public.site_photos(project_id, captured_at desc);
create index if not exists idx_project_docs_proj on public.project_documents(project_id, created_at desc);
create index if not exists idx_safety_proj on public.safety_records(project_id, record_date desc);
create index if not exists idx_contracts_proj on public.contracts_boq_items(project_id, boq_item_no);
create index if not exists idx_quality_checks_proj on public.quality_checks(project_id, check_date desc);
create index if not exists idx_ipc_proj on public.ipc_bills(project_id, created_at desc);
create index if not exists idx_dpr_proj on public.dpr_entries(project_id, report_date desc);
create index if not exists idx_mpr_proj on public.mpr_reports(project_id, reporting_month);
create index if not exists idx_hindrances_proj on public.hindrances(project_id, raised_date desc);
create index if not exists idx_manpower_proj on public.manpower_logs(project_id, log_date desc);
create index if not exists idx_schedule_proj on public.schedule_activities(project_id, wbs_code);
create index if not exists idx_mom_proj on public.mom_meetings(project_id, meeting_date desc);

-- Enable RLS & Policies for new tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'project_items', 'site_photos', 'project_documents', 'safety_records',
    'contracts_boq_items', 'quality_checks', 'ipc_bills', 'dpr_entries',
    'mpr_reports', 'hindrances', 'manpower_logs', 'schedule_activities', 'mom_meetings'
  ]
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists "auth_select_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_insert_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_update_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_delete_%s" on public.%I;', tbl, tbl);

    if tbl = 'project_items' then
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (true);',
        tbl, tbl
      );
    elsif tbl = 'project_documents' then
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (
          ((public.current_person()).role in (''admin'', ''pm_qc'', ''qc_lead'', ''qc_inspector''))
          or ((public.current_person()).role = ''client'' and access_permission = ''Client'')
          or (access_permission <> ''PMC only'' and (contractor_org_id is null or contractor_org_id = (public.current_person()).org_id))
        );',
        tbl, tbl
      );
    else
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (
          (public.current_person()).role in (''admin'', ''pm_qc'', ''qc_lead'', ''qc_inspector'', ''client'')
          or (public.current_person()).department in (''Management'', ''CXO'', ''PM'')
          or contractor_org_id is null
          or contractor_org_id = (public.current_person()).org_id
        );',
        tbl, tbl
      );
    end if;

    execute format(
      'create policy "auth_insert_%s" on public.%I for insert to authenticated with check (true);',
      tbl, tbl
    );
    execute format(
      'create policy "auth_update_%s" on public.%I for update to authenticated using (true) with check (true);',
      tbl, tbl
    );
    execute format(
      'create policy "auth_delete_%s" on public.%I for delete to authenticated using (true);',
      tbl, tbl
    );
  end loop;
end $$;

-- Update RFI policy to allow 'client' read visibility on project RFIs
drop policy if exists "rfi_select_policy" on public.rfis;
create policy "rfi_select_policy" on public.rfis
  for select to authenticated
  using (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector', 'client')
    or (public.current_person()).department in ('Management', 'CXO', 'PM')
    or contractor_org_id = (public.current_person()).org_id
  );

-- Grants for Data API
grant select, insert, update, delete on
  public.project_items,
  public.site_photos,
  public.project_documents,
  public.safety_records,
  public.contracts_boq_items,
  public.quality_checks,
  public.ipc_bills,
  public.dpr_entries,
  public.mpr_reports,
  public.hindrances,
  public.manpower_logs,
  public.schedule_activities,
  public.mom_meetings
to authenticated;
