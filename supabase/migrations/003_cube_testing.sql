-- ============================================================================
-- SiteCheck Cube Testing Module — Migration 003
-- ============================================================================

-- 1. CUBE SETTINGS (Per Project)
create table if not exists public.cube_settings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete cascade,
  cube_size_mm int not null default 150 check (cube_size_mm in (100, 150)),
  target_7d_pct numeric not null default 65,
  target_14d_pct numeric not null default 85,
  grouping_mode text not null default 'project_grade_supplier',
  rule_version text not null default 'IS456-2000-v1',
  labs jsonb not null default '["Site Lab", "NABL Third-Party Lab"]'::jsonb,
  sigma_overrides jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. CUBE SAMPLES
create table if not exists public.cube_samples (
  id uuid primary key default gen_random_uuid(),
  cube_id text not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_org_id uuid not null references public.organizations(id) on delete restrict,
  contractor_org_name text not null,
  rfi_id uuid references public.rfis(id) on delete set null,
  rfi_number text,
  no_rfi_flag boolean not null default false,
  wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  wbs_path text not null default '',
  element text not null,
  sub_location text not null default '',
  grade text not null,
  fck numeric not null,
  pour_volume_m3 numeric not null,
  mix_source text not null default 'RMC Supplier',
  supplier_name text not null default '',
  challan_no text not null default '',
  cement_type text not null default 'OPC 53',
  casting_at timestamptz not null,
  slump_mm numeric,
  lab_type text not null default 'Site Lab',
  casting_photo jsonb,
  status text not null default 'Curing' check (
    status in (
      'Curing', 'Due', 'Overdue', 'Provisional',
      'Passed', 'Failed / Invalid', 'Core test', 'Final review'
    )
  ),
  tags jsonb not null default '[]'::jsonb,
  due_7d timestamptz not null,
  due_14d timestamptz not null,
  due_28d timestamptz not null,
  created_by_person_id uuid references public.company_people(id) on delete set null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, cube_id)
);

-- 3. CUBE RESULTS (7, 14, 28-day test entries)
create table if not exists public.cube_results (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.cube_samples(id) on delete cascade,
  age_days int not null check (age_days in (7, 14, 28)),
  test_date timestamptz not null,
  average_mpa numeric not null,
  is_valid boolean not null default true,
  is_late boolean not null default false,
  lab_type text not null,
  attachments jsonb not null default '[]'::jsonb,
  entered_by_person_id uuid references public.company_people(id) on delete set null,
  entered_by_name text not null,
  is_locked boolean not null default true,
  created_at timestamptz not null default now(),
  unique (sample_id, age_days)
);

-- 4. CUBE SPECIMENS (3 cubes per age)
create table if not exists public.cube_specimens (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.cube_results(id) on delete cascade,
  cube_no int not null check (cube_no in (1, 2, 3)),
  load_kn numeric,
  size_mm int not null default 150,
  weight_kg numeric,
  strength_mpa numeric not null,
  unique (result_id, cube_no)
);

-- 5. CUBE EVALUATIONS (Rule version + individual/group outcomes)
create table if not exists public.cube_evaluations (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.cube_samples(id) on delete cascade,
  eval_scope text not null check (eval_scope in ('7d', '14d', '28d_individual', '28d_group', '28d_small_pour', 'core')),
  group_sample_ids jsonb not null default '[]'::jsonb,
  rule_version text not null default 'IS456-2000-v1',
  required_limit_mpa numeric not null,
  actual_mean_mpa numeric not null,
  outcome text not null,
  notes text,
  evaluated_at timestamptz not null default now()
);

-- 6. CUBE INVESTIGATIONS (Head Review, Core Tests, Final Decision)
create table if not exists public.cube_investigations (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.cube_samples(id) on delete cascade,
  investigation_type text not null check (investigation_type in ('Core test', 'Non-destructive / Other')),
  ordered_by_person_id uuid references public.company_people(id) on delete set null,
  ordered_by_name text not null,
  order_reason text not null,
  ordered_at timestamptz not null default now(),
  core_values jsonb not null default '[]'::jsonb,
  core_mean_mpa numeric,
  core_passed boolean,
  core_report jsonb,
  final_decision text check (final_decision in ('Keep', 'Strengthen', 'Demolish')),
  final_reason text,
  consultant_advice jsonb,
  decided_by_name text,
  decided_at timestamptz,
  is_locked boolean not null default false
);

-- 7. APPEND-ONLY CUBE AUDIT EVENTS
create table if not exists public.cube_audit_events (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.cube_samples(id) on delete cascade,
  event_type text not null,
  actor_id uuid references public.company_people(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  server_time timestamptz not null default now(),
  reason text,
  old_values jsonb,
  new_values jsonb,
  details text
);

-- INDEXES
create index if not exists idx_cube_samples_project_status on public.cube_samples(project_id, status);
create index if not exists idx_cube_samples_grade_supplier on public.cube_samples(project_id, grade, supplier_name, casting_at);
create index if not exists idx_cube_results_sample on public.cube_results(sample_id, age_days);
create index if not exists idx_cube_audit_sample on public.cube_audit_events(sample_id, server_time desc);

-- ROW-LEVEL SECURITY
alter table public.cube_settings enable row level security;
alter table public.cube_samples enable row level security;
alter table public.cube_results enable row level security;
alter table public.cube_specimens enable row level security;
alter table public.cube_evaluations enable row level security;
alter table public.cube_investigations enable row level security;
alter table public.cube_audit_events enable row level security;

create policy "cube_settings_select" on public.cube_settings for select to authenticated using (true);
create policy "cube_settings_manage" on public.cube_settings for all to authenticated using (true) with check (true);

create policy "cube_samples_select" on public.cube_samples
  for select to authenticated
  using (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector')
    or (public.current_person()).department in ('Management', 'CXO', 'PM')
    or contractor_org_id = (public.current_person()).org_id
  );

create policy "cube_samples_manage" on public.cube_samples
  for all to authenticated
  using (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector')
  )
  with check (
    (public.current_person()).role in ('admin', 'pm_qc', 'qc_lead', 'qc_inspector')
  );

create policy "cube_results_all" on public.cube_results
  for all to authenticated
  using (exists (select 1 from public.cube_samples s where s.id = sample_id))
  with check (exists (select 1 from public.cube_samples s where s.id = sample_id));

create policy "cube_specimens_all" on public.cube_specimens
  for all to authenticated
  using (exists (select 1 from public.cube_results r where r.id = result_id))
  with check (exists (select 1 from public.cube_results r where r.id = result_id));

create policy "cube_evaluations_all" on public.cube_evaluations
  for all to authenticated
  using (exists (select 1 from public.cube_samples s where s.id = sample_id))
  with check (exists (select 1 from public.cube_samples s where s.id = sample_id));

create policy "cube_investigations_all" on public.cube_investigations
  for all to authenticated
  using (exists (select 1 from public.cube_samples s where s.id = sample_id))
  with check (exists (select 1 from public.cube_samples s where s.id = sample_id));

create policy "cube_audit_select" on public.cube_audit_events
  for select to authenticated
  using (exists (select 1 from public.cube_samples s where s.id = sample_id));

create policy "cube_audit_insert" on public.cube_audit_events
  for insert to authenticated
  with check (exists (select 1 from public.cube_samples s where s.id = sample_id));

-- DATA API GRANTS
grant select, insert, update, delete on
  public.cube_settings,
  public.cube_samples,
  public.cube_results,
  public.cube_specimens,
  public.cube_evaluations,
  public.cube_investigations
to authenticated;

grant select, insert on public.cube_audit_events to authenticated;
