-- ============================================================================
-- Migration 005: Global Multi-Region Suite (V3.1) & Cross-Module Hooks
-- Reconciles Consolidated PRD Cross-Module Hooks + V3.1 Classification, MAR,
-- Jurisdictional Codes, Authority Hold Gating, Permits/NOC & BYOL Vault.
-- Safe & Idempotent to run in Supabase SQL Editor after 004_v3_perf_and_rfi_qty.sql.
-- ============================================================================

-- 1. Project Regional & Commercial Localization Columns + Multi-Currency
alter table public.projects drop constraint if exists projects_currency_check;
alter table public.projects
  add constraint projects_currency_check
  check (currency in ('INR', 'AED', 'SAR', 'QAR', 'USD', 'EUR', 'GBP', 'BDT'));

alter table public.projects
  add column if not exists region_profile text not null default 'india',
  add column if not exists classification_standard text not null default 'cpwd_is',
  add column if not exists commercial_mode text not null default 'boq_sor',
  add column if not exists tax_config jsonb not null default '{"taxType":"GST","ratePct":18,"splitMode":"cgst_sgst","tdsPct":2}'::jsonb,
  add column if not exists authority_hold_gating boolean not null default false,
  add column if not exists mar_strict_gate boolean not null default false;

alter table public.projects drop constraint if exists projects_region_profile_check;
alter table public.projects
  add constraint projects_region_profile_check
  check (region_profile in ('usa', 'europe', 'gcc', 'india', 'south_asia'));

alter table public.projects drop constraint if exists projects_classification_standard_check;
alter table public.projects
  add constraint projects_classification_standard_check
  check (classification_standard in ('csi_masterformat', 'uniclass', 'caws_nrm', 'cpwd_is', 'custom'));

alter table public.projects drop constraint if exists projects_commercial_mode_check;
alter table public.projects
  add constraint projects_commercial_mode_check
  check (commercial_mode in ('boq_sor', 'spec_aia'));

alter table public.projects
  alter column enabled_modules
  set default '["rfi","submittals","photos","documents","safety","contracts","quality","ipc","dpr","mpr","hindrances","manpower","schedule","mom","permits","dashboards"]'::jsonb;

-- 2. RFI Revision Extensions (Cross-Module Links, MAR, Authority Hold Gating)
alter table public.rfi_revisions
  add column if not exists linked_reference text,
  add column if not exists linked_mar_id uuid,
  add column if not exists authority_hold_status text not null default 'Not Required',
  add column if not exists authority_signed_by text,
  add column if not exists authority_signed_at timestamptz,
  add column if not exists authority_clearance_ref text;

alter table public.rfi_revisions drop constraint if exists rfi_revisions_authority_hold_status_check;
alter table public.rfi_revisions
  add constraint rfi_revisions_authority_hold_status_check
  check (authority_hold_status in ('Not Required', 'Pending Authority Witness', 'Authority Cleared'));

alter table public.rfi_audit_events drop constraint if exists rfi_audit_events_event_type_check;
alter table public.rfi_audit_events
  add constraint rfi_audit_events_event_type_check
  check (
    event_type in (
      'Draft created', 'Submitted', 'Assigned', 'Reassigned',
      'Review started', 'Decision', 'Authority Cleared', 'Withdrawn', 'Revoked'
    )
  );

-- Enforce WBS referential protection for non-null RFI references
do $$
begin
  alter table public.rfi_revisions drop constraint if exists rfi_revisions_wbs_node_id_fkey;
  alter table public.rfi_revisions
    add constraint rfi_revisions_wbs_node_id_fkey
    foreign key (wbs_node_id) references public.wbs_nodes(id) on delete restrict;
exception when others then
  raise notice 'Skipping rfi_revisions_wbs_node_id_fkey update: %', sqlerrm;
end $$;

create index if not exists idx_rfis_project_rfi_number on public.rfis (project_id, rfi_number);
create index if not exists idx_rfi_revisions_wbs_disc on public.rfi_revisions (wbs_node_id, discipline);
create index if not exists idx_rfi_revisions_cost_impact on public.rfi_revisions (rfi_id) where cost_or_time_impact = true;

-- 3. Polymorphic-Safe Cross-Module Hook Registry
create table if not exists public.rfi_module_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  rfi_id uuid not null references public.rfis(id) on delete cascade,
  rfi_revision_no int not null default 1,
  rfi_number text not null,
  wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  discipline text not null default 'Civil',
  target_module text not null check (target_module in ('quality_check', 'dpr', 'hindrance', 'submittals', 'permits')),
  target_record_id text not null,
  target_record_ref text not null,
  link_reason text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_rfi_module_links_lookup
  on public.rfi_module_links (project_id, target_module, rfi_id);

-- 4. Multi-Standard Classification Nodes & WBS Crosswalk
create table if not exists public.classification_nodes (
  id uuid primary key default gen_random_uuid(),
  standard text not null check (standard in ('csi_masterformat', 'uniclass', 'caws_nrm', 'cpwd_is', 'custom')),
  code text not null,
  title text not null,
  parent_code text,
  level int not null default 1,
  unique (standard, code)
);

create table if not exists public.wbs_classification_map (
  wbs_node_id uuid not null references public.wbs_nodes(id) on delete cascade,
  classification_node_id uuid not null references public.classification_nodes(id) on delete restrict,
  is_primary boolean not null default true,
  primary key (wbs_node_id, classification_node_id)
);

-- 5. Jurisdictional Code Registry & Crosswalk Rules (Metadata-Only, Copyright Safe)
create table if not exists public.jurisdictional_code_clauses (
  id uuid primary key default gen_random_uuid(),
  region_profile text not null check (region_profile in ('usa', 'europe', 'gcc', 'india', 'south_asia')),
  jurisdiction_code text not null,
  code_family text not null,
  clause_number text not null,
  clause_title text not null,
  testing_standard text,
  acceptance_summary text,
  unique (jurisdiction_code, code_family, clause_number)
);

create table if not exists public.classification_code_crosswalk (
  id uuid primary key default gen_random_uuid(),
  classification_node_id uuid not null references public.classification_nodes(id) on delete cascade,
  clause_id uuid not null references public.jurisdictional_code_clauses(id) on delete cascade,
  point_type text not null default 'Hold' check (point_type in ('Hold', 'Witness', 'Review')),
  requires_authority_signoff boolean not null default false,
  requires_mar_approval boolean not null default false,
  checklist_template_id uuid references public.checklist_templates(id) on delete set null
);

-- 6. Module 15: Submittals & Material Approval Requests (MAR)
create table if not exists public.project_submittals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  wbs_node_id uuid references public.wbs_nodes(id) on delete restrict,
  wbs_path text,
  classification_node_id uuid references public.classification_nodes(id) on delete set null,
  submittal_number text not null,
  revision int not null default 1,
  category text not null check (category in ('MAR', 'Shop Drawing', 'Method Statement', 'Mix Design', 'Pre-Qualification', 'As-Built')),
  discipline text not null,
  title text not null,
  manufacturer_name text,
  country_of_origin text,
  certificate_type text,
  certificate_number text,
  certificate_expiry date,
  status text not null default 'Draft' check (
    status in (
      'Draft', 'Submitted', 'Under Review',
      'Approved (A)', 'Approved with Comments (B)',
      'Revise & Resubmit (C)', 'Rejected (D)'
    )
  ),
  review_due_date date,
  reviewed_by text,
  reviewed_at date,
  review_remarks text,
  attachments jsonb not null default '[]'::jsonb,
  created_by text not null default '',
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (project_id, submittal_number, revision)
);

-- 7. Module 16: Statutory Permits & NOC Tracker
create table if not exists public.project_permits_noc (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid references public.organizations(id) on delete set null,
  wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  wbs_path text,
  permit_code text not null,
  authority_name text not null,
  permit_title text not null,
  application_ref text,
  submitted_date date,
  target_approval_date date,
  approved_date date,
  expiry_date date,
  is_critical_path boolean not null default true,
  status text not null default 'Not Started' check (
    status in ('Not Started', 'Applied', 'Query Raised', 'Approved', 'Expired')
  ),
  remarks text,
  attachments jsonb not null default '[]'::jsonb,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 8. BYOL (Bring Your Own License) Org Standards Vault
create table if not exists public.org_byol_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  publisher text not null,
  standard_code text not null,
  edition_year text not null,
  license_reference text not null,
  licensed_seats int not null default 1,
  storage_path text not null,
  file_name text,
  uploaded_by uuid references public.company_people(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.byol_clause_anchors (
  id uuid primary key default gen_random_uuid(),
  byol_document_id uuid not null references public.org_byol_documents(id) on delete cascade,
  clause_id uuid not null references public.jurisdictional_code_clauses(id) on delete cascade,
  page_number int not null,
  section_label text
);

-- 9. RLS Policies & Grants
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'classification_nodes',
    'wbs_classification_map',
    'jurisdictional_code_clauses',
    'classification_code_crosswalk',
    'rfi_module_links',
    'project_submittals',
    'project_permits_noc',
    'org_byol_documents',
    'byol_clause_anchors'
  ]
  loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists "auth_select_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_insert_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_update_%s" on public.%I;', tbl, tbl);
    execute format('drop policy if exists "auth_delete_%s" on public.%I;', tbl, tbl);

    if tbl in ('rfi_module_links', 'project_submittals', 'project_permits_noc') then
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (
          (public.current_person()).role in (''admin'', ''pm_qc'', ''qc_lead'', ''qc_inspector'', ''client'')
          or (public.current_person()).department in (''Management'', ''CXO'', ''PM'')
          or contractor_org_id is null
          or contractor_org_id = (public.current_person()).org_id
        );',
        tbl, tbl
      );
    elsif tbl = 'org_byol_documents' then
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (
          organization_id = (public.current_person()).org_id
          or (public.current_person()).role = ''admin''
        );',
        tbl, tbl
      );
    elsif tbl = 'byol_clause_anchors' then
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (
          exists (
            select 1 from public.org_byol_documents d
            where d.id = byol_document_id
              and (d.organization_id = (public.current_person()).org_id or (public.current_person()).role = ''admin'')
          )
        );',
        tbl, tbl
      );
    else
      execute format(
        'create policy "auth_select_%s" on public.%I for select to authenticated using (true);',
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
  public.rfi_module_links,
  public.classification_nodes,
  public.wbs_classification_map,
  public.jurisdictional_code_clauses,
  public.classification_code_crosswalk,
  public.project_submittals,
  public.project_permits_noc,
  public.org_byol_documents,
  public.byol_clause_anchors
to authenticated;

-- 10. Private Storage Bucket `byol-standards-vault` (Org-Isolated Seat Access)
do $$
begin
  insert into storage.buckets (id, name, public)
  values ('byol-standards-vault', 'byol-standards-vault', false)
  on conflict (id) do nothing;

  drop policy if exists "byol_vault_select_org" on storage.objects;
  drop policy if exists "byol_vault_insert_org" on storage.objects;
  drop policy if exists "byol_vault_update_org" on storage.objects;
  drop policy if exists "byol_vault_delete_org" on storage.objects;

  create policy "byol_vault_select_org" on storage.objects
    for select to authenticated
    using (
      bucket_id = 'byol-standards-vault'
      and (
        (storage.foldername(name))[1] = (public.current_person()).org_id::text
        or (public.current_person()).role = 'admin'
      )
    );

  create policy "byol_vault_insert_org" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'byol-standards-vault'
      and (
        (storage.foldername(name))[1] = (public.current_person()).org_id::text
        or (public.current_person()).role = 'admin'
      )
    );

  create policy "byol_vault_update_org" on storage.objects
    for update to authenticated
    using (
      bucket_id = 'byol-standards-vault'
      and (
        (storage.foldername(name))[1] = (public.current_person()).org_id::text
        or (public.current_person()).role = 'admin'
      )
    );

  create policy "byol_vault_delete_org" on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'byol-standards-vault'
      and (
        (storage.foldername(name))[1] = (public.current_person()).org_id::text
        or (public.current_person()).role = 'admin'
      )
    );
exception when others then
  raise notice 'Skipping byol-standards-vault bucket/policy setup: %', sqlerrm;
end $$;
