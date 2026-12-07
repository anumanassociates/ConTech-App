-- ============================================================================
-- SiteCheck RFI (Anuman App) — Supabase PostgreSQL Schema & RLS Policies
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ORGANIZATIONS
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('contractor', 'qc_team', 'client')),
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
      'pm_qc', 'pm_contractor', 'client', 'admin'
    )
  ),
  discipline text,
  status text not null default 'Active' check (status in ('Active', 'In-Active')),
  dismissed_alert_ids jsonb not null default '[]'::jsonb,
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
  project_type text not null default 'commercial' check (
    project_type in ('industrial', 'water', 'metro', 'infrastructure', 'commercial')
  ),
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
  enabled_modules jsonb not null default '["rfi","photos","documents","safety","contracts","quality","ipc","dpr","mpr","hindrances","manpower","schedule","mom","dashboards"]'::jsonb,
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
      'pm_qc', 'pm_contractor', 'client', 'admin'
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
  source_external_id text,
  rolled_up_activity_count int not null default 0,
  planned_qty numeric,
  qty_unit text,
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
      'pm_qc', 'pm_contractor', 'client', 'admin'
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
  rfi_category text not null default 'Request for Inspection' check (
    rfi_category in ('Request for Inspection', 'Request for Information')
  ),
  rfi_type text not null default 'Inspection' check (
    rfi_type in ('Inspection', 'Material approval', 'Technical query', 'Drawing clarification', 'Change')
  ),
  cost_or_time_impact boolean not null default false,
  affects_quantity boolean not null default false,
  boq_item_id uuid,
  qty_delta numeric,
  qty_unit text,
  cost_impact_estimate numeric,
  linked_hindrance_id uuid,
  linked_item_id uuid,
  extra_data jsonb not null default '{}'::jsonb,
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

-- 12. PROJECT ITEMS & SUB-ITEMS CATALOG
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

-- 13. MODULE 2: SITE PHOTOGRAPHS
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
  storage_path text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 14. MODULE 3: DOCUMENT MANAGEMENT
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

-- 15. MODULE 4: SAFETY CHECKS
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

-- 16. MODULE 5: CONTRACTS (BOQ)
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

-- 17. MODULE 6: QUALITY CHECK & NCR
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

-- 18. MODULE 7: IPC (BILLS & INVOICES)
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

-- 19. MODULE 8: DPR (DAILY PROGRESS REPORT)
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

-- 20. MODULE 9: MPR (MONTHLY PROGRESS REPORT)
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

-- 21. MODULE 10: HINDRANCES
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

-- 22. MODULE 11: MANPOWER REPORT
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

-- 23. MODULE 12: SCHEDULE OF PROJECTS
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

-- 24. MODULE 13: MOM (MINUTES OF MEETING)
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

-- INDEXES
create index if not exists idx_rfis_project_status on public.rfis(project_id, status);
create index if not exists idx_rfis_assigned_to on public.rfis(assigned_to_person_id);
create index if not exists idx_rfi_revisions_rfi on public.rfi_revisions(rfi_id, revision_no);
create index if not exists idx_rfi_audit_rfi on public.rfi_audit_events(rfi_id, server_time desc);
create index if not exists idx_wbs_project_parent on public.wbs_nodes(project_id, parent_id);
create index if not exists idx_project_members_lookup on public.project_members(project_id, person_id);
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

-- RFIs: Strict Contractor Isolation + QC/Admin/PM/Client visibility
create policy "rfi_select_policy" on public.rfis
  for select to authenticated
  using (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector', 'client')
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

-- Modules 2-13 & Project Items RLS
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
  public.delegations,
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

grant select, update on public.invite_codes to anon;
grant insert on public.company_people, public.project_members to anon;
grant execute on function public.current_person() to authenticated;
