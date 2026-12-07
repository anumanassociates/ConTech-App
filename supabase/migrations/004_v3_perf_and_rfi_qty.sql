-- ============================================================================
-- Migration 004: V3 Inspection vs. Information Workflow, Schedule Import WBS
-- Metadata, Storage Bucket (`rfi-photos`), and Lightweight Boot/Alert Support.
-- Safe & Idempotent to paste into Supabase SQL Editor after 003_14_modules_suite.
-- ============================================================================

-- 1. Separate Inspection Request (`Request for Inspection`) vs Information Request (`Request for Information`)
--    plus conditional quantity impact fields on `rfi_revisions`
alter table public.rfi_revisions
  add column if not exists rfi_category text not null default 'Request for Inspection',
  add column if not exists affects_quantity boolean not null default false,
  add column if not exists boq_item_id uuid,
  add column if not exists qty_delta numeric,
  add column if not exists qty_unit text,
  add column if not exists cost_impact_estimate numeric;

alter table public.rfi_revisions drop constraint if exists rfi_revisions_rfi_category_check;
alter table public.rfi_revisions
  add constraint rfi_revisions_rfi_category_check
  check (rfi_category in ('Request for Inspection', 'Request for Information'));

-- 2. Schedule import roll-up & quantity metadata on `wbs_nodes`
alter table public.wbs_nodes
  add column if not exists source_external_id text,
  add column if not exists rolled_up_activity_count int not null default 0,
  add column if not exists planned_qty numeric,
  add column if not exists qty_unit text;

-- 3. Storage path on `site_photos` so cloud mode avoids multi-MB inline base64 payloads
alter table public.site_photos
  add column if not exists storage_path text;

-- 4. Persist dismissed priority alert IDs per user
alter table public.company_people
  add column if not exists dismissed_alert_ids jsonb not null default '[]'::jsonb;

-- 5. Indexes for faster per-project lazy queries
create index if not exists idx_rfi_revisions_category on public.rfi_revisions (rfi_category);
create index if not exists idx_wbs_nodes_project_depth on public.wbs_nodes (project_id, depth, sort_order);

-- 6. Storage bucket `rfi-photos` + RLS policies (guarded for Supabase SQL roles)
do $$
begin
  insert into storage.buckets (id, name, public)
  values ('rfi-photos', 'rfi-photos', false)
  on conflict (id) do nothing;

  drop policy if exists "rfi_photos_select_auth" on storage.objects;
  drop policy if exists "rfi_photos_insert_auth" on storage.objects;
  drop policy if exists "rfi_photos_update_auth" on storage.objects;

  create policy "rfi_photos_select_auth" on storage.objects
    for select to authenticated
    using (bucket_id = 'rfi-photos');

  create policy "rfi_photos_insert_auth" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'rfi-photos');

  create policy "rfi_photos_update_auth" on storage.objects
    for update to authenticated
    using (bucket_id = 'rfi-photos')
    with check (bucket_id = 'rfi-photos');
exception when others then
  raise notice 'Skipping storage.buckets / storage.objects policy setup: %', sqlerrm;
end $$;
