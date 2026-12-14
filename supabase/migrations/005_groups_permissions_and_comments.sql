-- 005: Company-level 'employee' role, Project Groups & Permissions, Direct RFI Comments

-- 1. Allow 'employee' in role check constraints
ALTER TABLE public.company_people DROP CONSTRAINT IF EXISTS company_people_role_check;
ALTER TABLE public.company_people ADD CONSTRAINT company_people_role_check
  CHECK (role = ANY (ARRAY['admin'::text, 'contractor_engineer'::text, 'employee'::text, 'qc_lead'::text, 'qc_inspector'::text, 'pm_qc'::text, 'pm_contractor'::text]));

ALTER TABLE public.project_members DROP CONSTRAINT IF EXISTS project_members_role_check;
ALTER TABLE public.project_members ADD CONSTRAINT project_members_role_check
  CHECK (role = ANY (ARRAY['admin'::text, 'contractor_engineer'::text, 'employee'::text, 'qc_lead'::text, 'qc_inspector'::text, 'pm_qc'::text, 'pm_contractor'::text]));

ALTER TABLE public.invite_codes DROP CONSTRAINT IF EXISTS invite_codes_role_check;
ALTER TABLE public.invite_codes ADD CONSTRAINT invite_codes_role_check
  CHECK (role = ANY (ARRAY['admin'::text, 'contractor_engineer'::text, 'employee'::text, 'qc_lead'::text, 'qc_inspector'::text, 'pm_qc'::text, 'pm_contractor'::text]));

-- 2. Project Groups table
CREATE TABLE IF NOT EXISTS public.project_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  permissions jsonb NOT NULL DEFAULT '{"create":false,"view":true,"edit":false,"delete":false,"admin":false}'::jsonb,
  modules jsonb NOT NULL DEFAULT '{"projectSetup":false,"rfi":true,"cube":true,"qcQueue":false}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Link project_members -> project_groups and add unique constraint
ALTER TABLE public.project_members
  ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.project_groups(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'project_members_project_person_unique'
  ) THEN
    ALTER TABLE public.project_members
      ADD CONSTRAINT project_members_project_person_unique UNIQUE (project_id, person_id);
  END IF;
END $$;

-- 4. Direct comments on RFIs & Audit Event type 'Comment'
ALTER TABLE public.rfis
  ADD COLUMN IF NOT EXISTS comments jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.rfi_audit_events DROP CONSTRAINT IF EXISTS rfi_audit_events_event_type_check;
ALTER TABLE public.rfi_audit_events ADD CONSTRAINT rfi_audit_events_event_type_check
  CHECK (event_type = ANY (ARRAY['Draft created'::text, 'Submitted'::text, 'Assigned'::text, 'Reassigned'::text, 'Review started'::text, 'Decision'::text, 'Withdrawn'::text, 'Revoked'::text, 'Comment'::text]));

-- 5. RLS & Grants for project_groups
ALTER TABLE public.project_groups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auth_read_project_groups ON public.project_groups;
CREATE POLICY auth_read_project_groups ON public.project_groups
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS auth_manage_project_groups ON public.project_groups;
CREATE POLICY auth_manage_project_groups ON public.project_groups
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.project_groups TO authenticated, anon, service_role;

-- 6. Ensure Admin master control & employee access on rfis
DROP POLICY IF EXISTS rfi_select_policy ON public.rfis;
CREATE POLICY rfi_select_policy ON public.rfis
  FOR SELECT TO authenticated
  USING (
    (current_person()).role = ANY (ARRAY['admin'::text, 'pm_qc'::text, 'qc_lead'::text, 'qc_inspector'::text, 'employee'::text])
    OR (current_person()).department = ANY (ARRAY['Management'::text, 'CXO'::text, 'PM'::text, 'QC'::text])
    OR contractor_org_id = (current_person()).org_id
  );

DROP POLICY IF EXISTS rfi_update_scoped ON public.rfis;
CREATE POLICY rfi_update_scoped ON public.rfis
  FOR UPDATE TO authenticated
  USING (
    (current_person()).role = ANY (ARRAY['admin'::text, 'pm_qc'::text, 'qc_lead'::text, 'qc_inspector'::text, 'employee'::text])
    OR contractor_org_id = (current_person()).org_id
  );

DROP POLICY IF EXISTS admin_delete_rfis ON public.rfis;
CREATE POLICY admin_delete_rfis ON public.rfis
  FOR DELETE TO authenticated
  USING ((current_person()).role = 'admin'::text);
