-- ============================================================================
-- Migration 006: Global Construction Workflows (00-10), ISO 19650 CDE Overlay,
-- Commercial Change Events / Lien Waivers / COI / FIDIC 28d Time-Bar,
-- Last Planner System (LPS), EHS Expansion, and Net-New Modules 17 & 18
-- Idempotent & backward-compatible with Anuman V3.1 schema (001-005).
-- ============================================================================

-- 1. Projects default enabled_modules (add logistics & closeout for new projects)
alter table if exists public.projects
  alter column enabled_modules set default
    '["rfi","submittals","permits","photos","documents","safety","contracts","quality","ipc","dpr","mpr","hindrances","manpower","schedule","mom","dashboards","logistics","closeout"]'::jsonb;

-- 2. Extend rfi_module_links.target_module check constraint
alter table if exists public.rfi_module_links
  drop constraint if exists rfi_module_links_target_module_check;

alter table if exists public.rfi_module_links
  add constraint rfi_module_links_target_module_check
  check (
    target_module in (
      'quality_check', 'dpr', 'hindrance', 'submittals', 'permits',
      'change_event', 'schedule', 'logistics', 'closeout'
    )
  );

-- 3. ISO 19650 CDE columns + 2D Pin-Drop coordinates & Layer B columns on existing tables
alter table if exists public.project_documents
  add column if not exists cde_state text not null default 'WIP',
  add column if not exists suitability_code text not null default 'S0',
  add column if not exists file_storage_path text,
  add column if not exists file_mime_type text,
  add column if not exists file_url text;

alter table if exists public.project_documents
  drop constraint if exists project_documents_cde_state_check;
alter table if exists public.project_documents
  add constraint project_documents_cde_state_check
  check (cde_state in ('WIP', 'Shared', 'Published', 'Archived'));

alter table if exists public.project_submittals
  add column if not exists cde_state text not null default 'WIP',
  add column if not exists suitability_code text not null default 'S2';

alter table if exists public.project_submittals
  drop constraint if exists project_submittals_cde_state_check;
alter table if exists public.project_submittals
  add constraint project_submittals_cde_state_check
  check (cde_state in ('WIP', 'Shared', 'Published', 'Archived'));

alter table if exists public.rfi_revisions
  add column if not exists cde_state text not null default 'WIP',
  add column if not exists suitability_code text not null default 'S1',
  add column if not exists pin_coords jsonb;

alter table if exists public.rfi_revisions
  drop constraint if exists rfi_revisions_cde_state_check;
alter table if exists public.rfi_revisions
  add constraint rfi_revisions_cde_state_check
  check (cde_state in ('WIP', 'Shared', 'Published', 'Archived'));

alter table if exists public.safety_records
  add column if not exists safety_category text not null default 'inspection',
  add column if not exists loto_tag_no text,
  add column if not exists swppp_metric text,
  add column if not exists pin_coords jsonb;

alter table if exists public.safety_records
  drop constraint if exists safety_records_safety_category_check;
alter table if exists public.safety_records
  add constraint safety_records_safety_category_check
  check (safety_category in ('inspection', 'jha_swms', 'ptw_loto', 'incident_nearmiss', 'swppp_esg'));

alter table if exists public.contracts_boq_items
  add column if not exists coi_expiry_date date,
  add column if not exists bond_expiry_date date;

alter table if exists public.ipc_bills
  add column if not exists lien_waiver_status text not null default 'Not Required',
  add column if not exists retention_release_stage text not null default 'Held';

alter table if exists public.ipc_bills
  drop constraint if exists ipc_bills_lien_waiver_status_check;
alter table if exists public.ipc_bills
  add constraint ipc_bills_lien_waiver_status_check
  check (lien_waiver_status in ('Not Required', 'Conditional Received', 'Unconditional Received'));

alter table if exists public.ipc_bills
  drop constraint if exists ipc_bills_retention_release_stage_check;
alter table if exists public.ipc_bills
  add constraint ipc_bills_retention_release_stage_check
  check (retention_release_stage in ('Held', 'TOC 50% Released', 'Final DNP Released'));

alter table if exists public.hindrances
  add column if not exists fidic_notice_due_at date,
  add column if not exists fidic_notice_submitted boolean not null default false,
  add column if not exists fidic_notice_ref text;

alter table if exists public.schedule_activities
  add column if not exists lps_status text not null default 'Lookahead',
  add column if not exists ppc_completed boolean;

alter table if exists public.schedule_activities
  drop constraint if exists schedule_activities_lps_status_check;
alter table if exists public.schedule_activities
  add constraint schedule_activities_lps_status_check
  check (lps_status in ('Master', 'Lookahead', 'Constraint Blocked', 'Committed', 'Completed'));

-- 4. Folder 01_01: RIBA Stage Gates (0-7)
create table if not exists public.project_stage_gates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  stage_no int not null check (stage_no between 0 and 7),
  stage_name text not null,
  gate_status text not null default 'Not Started' check (
    gate_status in ('Not Started', 'In Review', 'Approved', 'Conditional')
  ),
  lead_reviewer text,
  signed_off_by text,
  signed_off_at date,
  deliverables_summary text not null default '',
  risk_notes text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. Folder 03_04: Formal Project Mail & Correspondence
create table if not exists public.project_mail (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  mail_no text not null,
  mail_type text not null default 'General Letter' check (
    mail_type in ('Contractual Notice', 'Transmittal', 'Instruction', 'Query', 'General Letter')
  ),
  subject text not null,
  sender_org text not null default '',
  recipient_org text not null default '',
  sent_date date not null default current_date,
  response_due_date date,
  responded_at date,
  status text not null default 'Open' check (status in ('Open', 'Responded', 'Closed')),
  linked_wbs_path text,
  body_summary text not null default '',
  response_summary text,
  cde_state text not null default 'Shared' check (cde_state in ('WIP', 'Shared', 'Published', 'Archived')),
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 6. Folder 08_02: Commercial Change Events (PCO / ASI / CCD / FIDIC Variation)
create table if not exists public.change_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  change_no text not null,
  event_type text not null default 'PCO' check (
    event_type in ('PCO', 'ASI', 'CCD', 'FIDIC Variation')
  ),
  title text not null,
  wbs_path text,
  linked_rfi_id uuid references public.rfis(id) on delete set null,
  linked_hindrance_id uuid references public.hindrances(id) on delete set null,
  boq_item_id uuid references public.contracts_boq_items(id) on delete set null,
  boq_item_ref text,
  qty_delta numeric not null default 0,
  unit text not null default 'LS',
  rate numeric not null default 0,
  cost_delta numeric not null default 0,
  time_impact_days int not null default 0,
  status text not null default 'Potential' check (
    status in ('Potential', 'Quoted', 'PMC Recommended', 'Client Approved', 'Executed', 'Rejected')
  ),
  raised_by text not null default '',
  raised_date date not null default current_date,
  executed_date date,
  justification text not null default '',
  cde_state text not null default 'WIP' check (cde_state in ('WIP', 'Shared', 'Published', 'Archived')),
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. Module 17: Site Store, Gate Pass & Equipment
create table if not exists public.project_gate_passes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  pass_no text not null,
  direction text not null default 'Inward' check (direction in ('Inward', 'Outward', 'Returnable')),
  pass_date date not null default current_date,
  vehicle_no text not null default '',
  driver_name text not null default '',
  vendor_or_party text not null default '',
  material_summary text not null default '',
  qty_description text not null default '',
  wbs_path text,
  po_or_challan_no text,
  status text not null default 'Requested' check (
    status in ('Requested', 'Storekeeper Verified', 'PM Approved', 'Security Cleared', 'Rejected')
  ),
  requested_by text not null default '',
  approved_by text,
  security_guard_name text,
  cleared_at timestamptz,
  photo_data_url text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.site_inventory_ledger (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  txn_no text not null,
  txn_type text not null default 'GRN' check (
    txn_type in ('Opening', 'Indent', 'GRN', 'Store Issue', 'Return', 'Plant Calibration')
  ),
  txn_date date not null default current_date,
  item_code text not null,
  item_name text not null,
  unit text not null default 'Nos',
  quantity numeric not null default 0,
  wbs_path text,
  party_name text,
  equipment_id text,
  calibration_due_date date,
  running_hours numeric,
  recorded_by text not null default '',
  remarks text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 8. Module 18: Commissioning, Snag List & Handover
create table if not exists public.project_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  asset_tag text not null,
  asset_name text not null,
  discipline text not null default 'MEP',
  wbs_path text,
  location_text text not null default '',
  manufacturer text,
  serial_no text,
  cx_stage text not null default 'Installed' check (
    cx_stage in ('Installed', 'Pre-Functional', 'FPT Ready', 'FPT Witnessed', 'Commissioned')
  ),
  witness_by text,
  commissioned_date date,
  om_manual_ref text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.punch_list_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  snag_no text not null,
  title text not null,
  discipline text not null default 'Finishing',
  severity text not null default 'Major' check (severity in ('Minor', 'Major', 'Critical')),
  wbs_path text,
  location_text text not null default '',
  assigned_trade text not null default '',
  due_date date,
  status text not null default 'Open' check (
    status in ('Open', 'Rectified', 'QC Verified', 'Closed')
  ),
  raised_by text not null default '',
  rectified_by text,
  verified_by text,
  pin_coords jsonb,
  before_photo_url text,
  after_photo_url text,
  remarks text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.project_handover_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  certificate_no text not null,
  certificate_type text not null default 'TOC / Substantial Completion' check (
    certificate_type in ('Sectional Completion', 'TOC / Substantial Completion', 'Performance Certificate', 'O&M Handover Pack')
  ),
  scope_area text not null default 'Entire Works',
  issued_date date,
  dnp_start_date date,
  dnp_end_date date,
  om_manuals_complete boolean not null default false,
  as_builts_complete boolean not null default false,
  spares_handed_over boolean not null default false,
  training_completed boolean not null default false,
  final_account_settled boolean not null default false,
  status text not null default 'Preparing' check (
    status in ('Preparing', 'Issued', 'In DNP', 'Final Signed Off')
  ),
  signed_by text,
  remarks text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 9. Performance Indexes
create index if not exists idx_stage_gates_proj on public.project_stage_gates(project_id, stage_no);
create index if not exists idx_project_mail_proj on public.project_mail(project_id, sent_date desc);
create index if not exists idx_change_events_proj on public.change_events(project_id, raised_date desc);
create index if not exists idx_gate_passes_proj on public.project_gate_passes(project_id, pass_date desc);
create index if not exists idx_inventory_proj on public.site_inventory_ledger(project_id, txn_date desc);
create index if not exists idx_assets_proj on public.project_assets(project_id, asset_tag);
create index if not exists idx_punch_proj on public.punch_list_items(project_id, created_at desc);
create index if not exists idx_handover_proj on public.project_handover_records(project_id, created_at desc);

-- 10. Row-Level Security & Authenticated Grants
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'project_stage_gates',
    'project_mail',
    'change_events',
    'project_gate_passes',
    'site_inventory_ledger',
    'project_assets',
    'punch_list_items',
    'project_handover_records'
  ]
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists "auth_select_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_insert_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_update_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_delete_%s" on public.%I;', tbl, tbl);

    execute format(
      'create policy "auth_select_%s" on public.%I for select to authenticated using (
        (public.current_person()).role in (''admin'', ''pm_qc'', ''qc_lead'', ''qc_inspector'', ''client'')
        or (public.current_person()).department in (''Management'', ''CXO'', ''PM'')
        or contractor_org_id is null
        or contractor_org_id = (public.current_person()).org_id
      );',
      tbl, tbl
    );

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
  public.project_stage_gates,
  public.project_mail,
  public.change_events,
  public.project_gate_passes,
  public.site_inventory_ledger,
  public.project_assets,
  public.punch_list_items,
  public.project_handover_records
to authenticated;
