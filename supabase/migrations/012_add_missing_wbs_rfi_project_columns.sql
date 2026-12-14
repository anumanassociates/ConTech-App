-- 012_add_missing_wbs_rfi_project_columns.sql
-- Adds columns sent by frontend repositories that were missing from live DB tables,
-- and backfills missing revision rows for orphaned RFIs so assigned inspections render.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS wbs_mode text NOT NULL DEFAULT 'hybrid';

ALTER TABLE public.wbs_nodes
  ADD COLUMN IF NOT EXISTS code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS depth int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS execution_mode text NOT NULL DEFAULT 'sequential',
  ADD COLUMN IF NOT EXISTS stream_group text,
  ADD COLUMN IF NOT EXISTS allow_rfi boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0;

ALTER TABLE public.rfi_revisions
  ADD COLUMN IF NOT EXISTS wbs_node_id uuid REFERENCES public.wbs_nodes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS wbs_path text;

CREATE INDEX IF NOT EXISTS idx_rfi_revisions_wbs_node_id
  ON public.rfi_revisions(wbs_node_id);

-- Recover any existing RFI header rows whose revision insert previously failed
INSERT INTO public.rfi_revisions (
  rfi_id,
  revision_no,
  status,
  tower,
  floor,
  sub_location,
  element,
  discipline,
  template_id,
  activity_name,
  point_type,
  work_description,
  drawing_number,
  requested_inspection_at,
  site_contact_name,
  site_contact_phone,
  self_checked_by,
  declaration_accepted,
  checklist_answers,
  attachments,
  qc_attachments,
  submitted_at,
  assigned_at,
  is_locked
)
SELECT
  r.id,
  GREATEST(r.current_revision, 1),
  r.status,
  COALESCE((SELECT w.name FROM public.wbs_nodes w WHERE w.project_id = r.project_id AND w.parent_id IS NULL LIMIT 1), 'Site'),
  'All Levels',
  'Restored from RFI header',
  'Inspection Element',
  'Structure',
  'tpl-structure',
  'Structure Inspection',
  'Hold',
  'RFI recovered after revision column schema sync.',
  'REF-01',
  COALESCE(r.created_at, now()) + interval '24 hours',
  COALESCE(NULLIF(r.created_by_name, ''), 'Site Engineer'),
  '-',
  COALESCE(NULLIF(r.created_by_name, ''), 'Site Engineer'),
  true,
  '[]'::jsonb,
  '[]'::jsonb,
  '[]'::jsonb,
  r.created_at,
  CASE WHEN r.assigned_to_person_id IS NOT NULL THEN r.updated_at ELSE NULL END,
  (r.status <> 'Draft')
FROM public.rfis r
WHERE NOT EXISTS (
  SELECT 1 FROM public.rfi_revisions rev
  WHERE rev.rfi_id = r.id AND rev.revision_no = GREATEST(r.current_revision, 1)
);
