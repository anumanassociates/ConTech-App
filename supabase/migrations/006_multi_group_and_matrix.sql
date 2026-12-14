-- 006: Support multi-group membership and granular permission matrix

ALTER TABLE public.project_members
  ADD COLUMN IF NOT EXISTS group_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];

-- Backfill group_ids from legacy single group_id if present
UPDATE public.project_members
SET group_ids = ARRAY[group_id]
WHERE group_id IS NOT NULL AND (group_ids IS NULL OR cardinality(group_ids) = 0);

ALTER TABLE public.project_groups
  ADD COLUMN IF NOT EXISTS matrix jsonb NOT NULL DEFAULT '{}'::jsonb;
