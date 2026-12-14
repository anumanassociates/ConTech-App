-- ============================================================================
-- Migration 008: Security Lockdown, Multi-Tenant Isolation, Auth Auto-Link,
-- Group-Matrix RLS, Atomic Project Counters & Index Hygiene
-- ============================================================================

-- 1. TENANTS TABLE (Separates White-Label Client Company from Stakeholders)
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  logo_url text,
  logo_path text,
  address text,
  contact text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON TABLE public.tenants TO authenticated;

-- Seed default tenant from existing primary org branding
INSERT INTO public.tenants (id, name, logo_url, address, contact)
SELECT
  '00000000-0000-0000-0000-000000000001'::uuid,
  COALESCE(
    (SELECT name FROM public.organizations WHERE id = '11111111-1111-1111-1111-111111111101'),
    'Anuman Associates'
  ),
  COALESCE(
    (SELECT logo_url FROM public.organizations WHERE id = '11111111-1111-1111-1111-111111111101'),
    (SELECT logo_url FROM public.organizations WHERE logo_url IS NOT NULL LIMIT 1)
  ),
  (SELECT address FROM public.organizations WHERE id = '11111111-1111-1111-1111-111111111101'),
  (SELECT contact FROM public.organizations WHERE id = '11111111-1111-1111-1111-111111111101')
ON CONFLICT (id) DO NOTHING;

-- Restore accidental rename on contractor org 1102 if caused by unordered orgs[0]
UPDATE public.organizations
SET name = 'Apex Infra'
WHERE id = '11111111-1111-1111-1111-111111111102' AND length(trim(name)) <= 2;

-- 2. ADD tenant_id TO CORE TABLES
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS logo_path text;

ALTER TABLE public.company_people
  ADD COLUMN IF NOT EXISTS tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

ALTER TABLE public.checklist_templates
  ADD COLUMN IF NOT EXISTS tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

ALTER TABLE public.invite_codes
  ADD COLUMN IF NOT EXISTS tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- 3. DROP DUPLICATE INDEX & ADD MISSING FK COVERING INDEXES
ALTER TABLE public.project_members DROP CONSTRAINT IF EXISTS project_members_project_person_unique;

CREATE INDEX IF NOT EXISTS idx_company_people_org_id ON public.company_people(org_id);
CREATE INDEX IF NOT EXISTS idx_company_people_tenant_id ON public.company_people(tenant_id);
CREATE INDEX IF NOT EXISTS idx_organizations_tenant_id ON public.organizations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_projects_tenant_id ON public.projects(tenant_id);
CREATE INDEX IF NOT EXISTS idx_project_groups_project_id ON public.project_groups(project_id);
CREATE INDEX IF NOT EXISTS idx_project_members_person_id ON public.project_members(person_id);
CREATE INDEX IF NOT EXISTS idx_project_members_group_id ON public.project_members(group_id);
CREATE INDEX IF NOT EXISTS idx_wbs_nodes_parent_id ON public.wbs_nodes(parent_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_project_id ON public.invite_codes(project_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_org_id ON public.invite_codes(org_id);
CREATE INDEX IF NOT EXISTS idx_rfis_contractor_org_id ON public.rfis(contractor_org_id);
CREATE INDEX IF NOT EXISTS idx_rfis_created_by_person_id ON public.rfis(created_by_person_id);
CREATE INDEX IF NOT EXISTS idx_rfi_audit_events_actor_id ON public.rfi_audit_events(actor_id);
CREATE INDEX IF NOT EXISTS idx_delegations_project_id ON public.delegations(project_id);
CREATE INDEX IF NOT EXISTS idx_delegations_from_person_id ON public.delegations(from_person_id);
CREATE INDEX IF NOT EXISTS idx_delegations_to_person_id ON public.delegations(to_person_id);
CREATE INDEX IF NOT EXISTS idx_cube_samples_contractor_org_id ON public.cube_samples(contractor_org_id);
CREATE INDEX IF NOT EXISTS idx_cube_samples_created_by ON public.cube_samples(created_by_person_id);
CREATE INDEX IF NOT EXISTS idx_cube_samples_rfi_id ON public.cube_samples(rfi_id);
CREATE INDEX IF NOT EXISTS idx_cube_samples_wbs_node_id ON public.cube_samples(wbs_node_id);
CREATE INDEX IF NOT EXISTS idx_cube_results_entered_by ON public.cube_results(entered_by_person_id);
CREATE INDEX IF NOT EXISTS idx_cube_evaluations_sample_id ON public.cube_evaluations(sample_id);
CREATE INDEX IF NOT EXISTS idx_cube_investigations_sample_id ON public.cube_investigations(sample_id);
CREATE INDEX IF NOT EXISTS idx_cube_investigations_ordered_by ON public.cube_investigations(ordered_by_person_id);
CREATE INDEX IF NOT EXISTS idx_cube_audit_events_actor_id ON public.cube_audit_events(actor_id);

-- 4. AUTO-LINK auth_user_id ON EXISTING + NEW AUTH USERS
UPDATE public.company_people cp
SET auth_user_id = u.id
FROM auth.users u
WHERE cp.auth_user_id IS NULL
  AND lower(cp.email) = lower(u.email);

CREATE OR REPLACE FUNCTION public.link_my_auth_person()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_person_id uuid;
BEGIN
  IF v_uid IS NULL OR v_email IS NULL THEN
    RETURN NULL;
  END IF;
  UPDATE public.company_people
  SET auth_user_id = v_uid
  WHERE auth_user_id IS NULL
    AND lower(email) = lower(v_email)
  RETURNING id INTO v_person_id;

  IF v_person_id IS NULL THEN
    SELECT id INTO v_person_id
    FROM public.company_people
    WHERE auth_user_id = v_uid
    LIMIT 1;
  END IF;
  RETURN v_person_id;
END;
$$;

REVOKE ALL ON FUNCTION public.link_my_auth_person() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.link_my_auth_person() TO authenticated;

-- 5. ATOMIC INVITE CODE REDEMPTION RPC (Replaces unsafe anon table inserts)
CREATE OR REPLACE FUNCTION public.redeem_invite_signup(
  p_code text,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text,
  p_auth_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_inv public.invite_codes;
  v_auth_exists boolean;
  v_person_id uuid := gen_random_uuid();
  v_member_id uuid := gen_random_uuid();
  v_emp_count int;
  v_clean_email text := lower(trim(p_email));
BEGIN
  -- Verify auth_user_id really exists in auth.users with the same email
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = p_auth_user_id AND lower(email) = v_clean_email
  ) INTO v_auth_exists;

  IF NOT v_auth_exists THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Auth account verification failed.');
  END IF;

  SELECT * INTO v_inv
  FROM public.invite_codes
  WHERE lower(code) = lower(trim(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invite code not found.');
  END IF;
  IF v_inv.used_by_email IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invite code has already been used.');
  END IF;
  IF v_inv.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invite code has expired.');
  END IF;

  SELECT count(*) + 1 INTO v_emp_count FROM public.company_people WHERE tenant_id = v_inv.tenant_id;

  INSERT INTO public.company_people (
    id, auth_user_id, tenant_id, org_id, employee_id, first_name, last_name,
    phone, email, designation, department, role, discipline, status
  ) VALUES (
    v_person_id,
    p_auth_user_id,
    v_inv.tenant_id,
    v_inv.org_id,
    'EXT-' || lpad(v_emp_count::text, 2, '0'),
    trim(p_first_name),
    trim(p_last_name),
    trim(p_phone),
    v_clean_email,
    CASE WHEN v_inv.role = 'contractor_engineer' THEN 'Engineer' ELSE 'Staff' END,
    CASE WHEN v_inv.role = 'contractor_engineer' THEN 'Contractor' ELSE 'QC' END,
    v_inv.role,
    v_inv.discipline,
    'Active'
  );

  INSERT INTO public.project_members (
    id, project_id, person_id, role, discipline, active
  ) VALUES (
    v_member_id,
    v_inv.project_id,
    v_person_id,
    v_inv.role,
    v_inv.discipline,
    true
  )
  ON CONFLICT (project_id, person_id) DO UPDATE SET active = true;

  UPDATE public.invite_codes
  SET used_by_email = v_clean_email
  WHERE id = v_inv.id;

  RETURN jsonb_build_object(
    'ok', true,
    'personId', v_person_id,
    'memberId', v_member_id,
    'tenantId', v_inv.tenant_id,
    'orgId', v_inv.org_id,
    'projectId', v_inv.project_id,
    'role', v_inv.role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_invite_signup(text, text, text, text, text, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.redeem_invite_signup(text, text, text, text, text, uuid) TO anon, authenticated;

-- Also allow safe pre-check of an invite code without exposing all invite_codes rows
CREATE OR REPLACE FUNCTION public.verify_invite_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.invite_codes;
BEGIN
  SELECT * INTO v_inv
  FROM public.invite_codes
  WHERE lower(code) = lower(trim(p_code))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invite code not found. Check the code with your Admin.');
  END IF;
  IF v_inv.used_by_email IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invite code has already been used.');
  END IF;
  IF v_inv.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invite code has expired.');
  END IF;
  RETURN jsonb_build_object('ok', true, 'projectId', v_inv.project_id, 'role', v_inv.role);
END;
$$;

REVOKE ALL ON FUNCTION public.verify_invite_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.verify_invite_code(text) TO anon, authenticated;

-- 6. SECURITY DEFINER RBAC FUNCTIONS
REVOKE EXECUTE ON FUNCTION public.current_person() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.current_person() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_people
    WHERE auth_user_id = auth.uid()
      AND status = 'Active'
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_admin() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.has_project_permission(
  p_project_id uuid,
  p_node text,
  p_action text DEFAULT 'view'
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_person public.company_people;
  v_proj_tenant uuid;
  v_member public.project_members;
  v_group_ids uuid[];
  v_legacy_mod text;
BEGIN
  SELECT * INTO v_person FROM public.current_person();
  IF NOT FOUND OR v_person.status <> 'Active' THEN
    RETURN false;
  END IF;

  SELECT tenant_id INTO v_proj_tenant FROM public.projects WHERE id = p_project_id;
  IF v_proj_tenant IS NULL OR v_proj_tenant <> v_person.tenant_id THEN
    RETURN false;
  END IF;

  IF v_person.role = 'admin' THEN
    RETURN true;
  END IF;

  -- Check direct project membership OR active delegation
  SELECT pm.* INTO v_member
  FROM public.project_members pm
  WHERE pm.project_id = p_project_id
    AND pm.active = true
    AND (
      pm.person_id = v_person.id
      OR pm.person_id IN (
        SELECT d.from_person_id FROM public.delegations d
        WHERE d.project_id = p_project_id
          AND d.to_person_id = v_person.id
          AND current_date BETWEEN d.start_date AND d.end_date
      )
    )
  ORDER BY (pm.person_id = v_person.id) DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  v_group_ids := COALESCE(v_member.group_ids, '{}'::uuid[]);
  IF v_member.group_id IS NOT NULL AND NOT (v_member.group_id = ANY(v_group_ids)) THEN
    v_group_ids := array_append(v_group_ids, v_member.group_id);
  END IF;

  IF cardinality(v_group_ids) > 0 THEN
    v_legacy_mod := CASE
      WHEN p_node LIKE 'projectSetup%' THEN 'projectSetup'
      WHEN p_node = 'quality.rfi' THEN 'rfi'
      WHEN p_node = 'quality.cube' THEN 'cube'
      WHEN p_node = 'quality.qcQueue' THEN 'qcQueue'
      ELSE 'rfi'
    END;

    RETURN EXISTS (
      SELECT 1
      FROM public.project_groups g
      WHERE g.project_id = p_project_id
        AND g.id = ANY(v_group_ids)
        AND (
          (
            jsonb_typeof(g.matrix) = 'object'
            AND g.matrix <> '{}'::jsonb
            AND (
              COALESCE((g.matrix -> p_node ->> 'admin')::boolean, false) = true
              OR COALESCE((g.matrix -> p_node ->> p_action)::boolean, false) = true
            )
          )
          OR (
            (g.matrix IS NULL OR g.matrix = '{}'::jsonb)
            AND COALESCE((g.modules ->> v_legacy_mod)::boolean, false) = true
            AND (
              COALESCE((g.permissions ->> 'admin')::boolean, false) = true
              OR COALESCE((g.permissions ->> p_action)::boolean, false) = true
            )
          )
        )
    );
  END IF;

  -- Legacy role fallback when no group is assigned yet
  IF v_member.role IN ('pm_qc', 'qc_lead') THEN
    RETURN true;
  ELSIF v_member.role = 'qc_inspector' THEN
    RETURN (p_node NOT LIKE 'projectSetup%') AND p_action NOT IN ('delete', 'admin');
  ELSIF v_member.role IN ('contractor_engineer', 'pm_contractor') THEN
    RETURN p_node IN ('quality.rfi', 'quality.cube', 'dashboard.analytics')
      AND p_action NOT IN ('delete', 'admin');
  END IF;

  RETURN p_action = 'view' AND p_node IN ('quality.rfi', 'quality.cube', 'dashboard.analytics');
END;
$$;

REVOKE ALL ON FUNCTION public.has_project_permission(uuid, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.has_project_permission(uuid, text, text) TO authenticated;

-- 7. ATOMIC PROJECT SEQUENCES FOR RFI & CUBE NUMBERS
CREATE TABLE IF NOT EXISTS public.project_counters (
  project_id uuid PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  next_rfi int NOT NULL DEFAULT 417,
  next_cube int NOT NULL DEFAULT 1
);

ALTER TABLE public.project_counters ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON TABLE public.project_counters TO authenticated;

DROP POLICY IF EXISTS project_counters_policy ON public.project_counters;
CREATE POLICY project_counters_policy ON public.project_counters
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_counters.project_id
        AND p.tenant_id = (public.current_person()).tenant_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_counters.project_id
        AND p.tenant_id = (public.current_person()).tenant_id
    )
  );

CREATE OR REPLACE FUNCTION public.assign_next_rfi_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq int;
  v_max_existing int;
BEGIN
  IF NEW.rfi_number IS NULL OR NEW.rfi_number = '' OR NEW.rfi_number = 'AUTO' THEN
    INSERT INTO public.project_counters (project_id, next_rfi, next_cube)
    VALUES (NEW.project_id, 417, 1)
    ON CONFLICT (project_id) DO NOTHING;

    SELECT next_rfi INTO v_seq
    FROM public.project_counters
    WHERE project_id = NEW.project_id
    FOR UPDATE;

    SELECT COALESCE(MAX(NULLIF(regexp_replace(rfi_number, '[^0-9]', '', 'g'), '')::int), 416) + 1
    INTO v_max_existing
    FROM public.rfis
    WHERE project_id = NEW.project_id;

    v_seq := GREATEST(v_seq, v_max_existing);
    NEW.rfi_number := 'RFI-' || lpad(v_seq::text, 4, '0');

    UPDATE public.project_counters
    SET next_rfi = v_seq + 1
    WHERE project_id = NEW.project_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_next_rfi_number ON public.rfis;
CREATE TRIGGER trg_assign_next_rfi_number
  BEFORE INSERT ON public.rfis
  FOR EACH ROW EXECUTE FUNCTION public.assign_next_rfi_number();

CREATE OR REPLACE FUNCTION public.assign_next_cube_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq int;
  v_max_existing int;
BEGIN
  IF NEW.cube_id IS NULL OR NEW.cube_id = '' OR NEW.cube_id = 'AUTO' THEN
    INSERT INTO public.project_counters (project_id, next_rfi, next_cube)
    VALUES (NEW.project_id, 417, 1)
    ON CONFLICT (project_id) DO NOTHING;

    SELECT next_cube INTO v_seq
    FROM public.project_counters
    WHERE project_id = NEW.project_id
    FOR UPDATE;

    SELECT COALESCE(MAX(NULLIF(regexp_replace(cube_id, '[^0-9]', '', 'g'), '')::int), 0) + 1
    INTO v_max_existing
    FROM public.cube_samples
    WHERE project_id = NEW.project_id;

    v_seq := GREATEST(v_seq, v_max_existing);
    NEW.cube_id := 'CUBE-' || lpad(v_seq::text, 4, '0');

    UPDATE public.project_counters
    SET next_cube = v_seq + 1
    WHERE project_id = NEW.project_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_next_cube_id ON public.cube_samples;
CREATE TRIGGER trg_assign_next_cube_id
  BEFORE INSERT ON public.cube_samples
  FOR EACH ROW EXECUTE FUNCTION public.assign_next_cube_id();

-- 8. REPLACE OVER-PERMISSIVE RLS POLICIES WITH STRICT TENANT + RBAC POLICIES
-- 8a. Tenants
DROP POLICY IF EXISTS tenant_read ON public.tenants;
CREATE POLICY tenant_read ON public.tenants
  FOR SELECT TO authenticated
  USING (id = (public.current_person()).tenant_id);

DROP POLICY IF EXISTS tenant_admin_write ON public.tenants;
CREATE POLICY tenant_admin_write ON public.tenants
  FOR UPDATE TO authenticated
  USING (public.is_active_admin() AND id = (public.current_person()).tenant_id)
  WITH CHECK (public.is_active_admin() AND id = (public.current_person()).tenant_id);

-- 8b. Organizations (Tenant-scoped; Admin write only)
DROP POLICY IF EXISTS auth_read_orgs ON public.organizations;
DROP POLICY IF EXISTS auth_manage_orgs ON public.organizations;
CREATE POLICY orgs_read_tenant ON public.organizations
  FOR SELECT TO authenticated
  USING (tenant_id = (public.current_person()).tenant_id);
CREATE POLICY orgs_admin_insert ON public.organizations
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY orgs_admin_update ON public.organizations
  FOR UPDATE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id)
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY orgs_admin_delete ON public.organizations
  FOR DELETE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);

-- 8c. Company People (Remove anon INSERT; tenant-scoped; admin write only)
DROP POLICY IF EXISTS auth_read_people ON public.company_people;
DROP POLICY IF EXISTS admin_manage_people ON public.company_people;
DROP POLICY IF EXISTS invite_signup_insert_person ON public.company_people;
CREATE POLICY people_read_tenant ON public.company_people
  FOR SELECT TO authenticated
  USING (
    tenant_id = (public.current_person()).tenant_id
    OR lower(email) = lower(auth.jwt() ->> 'email')
  );
CREATE POLICY people_admin_insert ON public.company_people
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY people_admin_update ON public.company_people
  FOR UPDATE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id)
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY people_admin_delete ON public.company_people
  FOR DELETE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);

-- 8d. Projects (Tenant-scoped; Admin sees all, members see assigned projects)
DROP POLICY IF EXISTS auth_read_projects ON public.projects;
DROP POLICY IF EXISTS admin_delete_projects ON public.projects;
DROP POLICY IF EXISTS auth_manage_projects ON public.projects;
DROP POLICY IF EXISTS auth_update_projects ON public.projects;
CREATE POLICY projects_read_scoped ON public.projects
  FOR SELECT TO authenticated
  USING (
    tenant_id = (public.current_person()).tenant_id
    AND (
      public.is_active_admin()
      OR EXISTS (
        SELECT 1 FROM public.project_members pm
        WHERE pm.project_id = projects.id
          AND pm.person_id = (public.current_person()).id
          AND pm.active = true
      )
    )
  );
CREATE POLICY projects_admin_insert ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY projects_update_scoped ON public.projects
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (public.current_person()).tenant_id
    AND (
      public.is_active_admin()
      OR public.has_project_permission(id, 'projectSetup.qualitySla', 'edit')
      OR public.has_project_permission(id, 'projectSetup.wbs', 'edit')
    )
  );
CREATE POLICY projects_admin_delete ON public.projects
  FOR DELETE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);

-- 8e. Project Members (Remove anon INSERT & permissive ALL)
DROP POLICY IF EXISTS auth_read_members ON public.project_members;
DROP POLICY IF EXISTS auth_manage_members ON public.project_members;
DROP POLICY IF EXISTS invite_signup_insert_member ON public.project_members;
CREATE POLICY members_read_scoped ON public.project_members
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_members.project_id
        AND p.tenant_id = (public.current_person()).tenant_id
    )
  );
CREATE POLICY members_insert_scoped ON public.project_members
  FOR INSERT TO authenticated
  WITH CHECK (public.has_project_permission(project_id, 'projectSetup.people', 'edit'));
CREATE POLICY members_update_scoped ON public.project_members
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'projectSetup.people', 'edit'))
  WITH CHECK (public.has_project_permission(project_id, 'projectSetup.people', 'edit'));
CREATE POLICY members_delete_scoped ON public.project_members
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'projectSetup.people', 'edit'));

-- 8f. Project Groups
DROP POLICY IF EXISTS auth_read_project_groups ON public.project_groups;
DROP POLICY IF EXISTS auth_manage_project_groups ON public.project_groups;
CREATE POLICY groups_read_scoped ON public.project_groups
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_groups.project_id
        AND p.tenant_id = (public.current_person()).tenant_id
    )
  );
CREATE POLICY groups_insert_scoped ON public.project_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.has_project_permission(project_id, 'projectSetup.people', 'admin'));
CREATE POLICY groups_update_scoped ON public.project_groups
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'projectSetup.people', 'admin'))
  WITH CHECK (public.has_project_permission(project_id, 'projectSetup.people', 'admin'));
CREATE POLICY groups_delete_scoped ON public.project_groups
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'projectSetup.people', 'admin'));

-- 8g. WBS Nodes
DROP POLICY IF EXISTS auth_read_wbs ON public.wbs_nodes;
DROP POLICY IF EXISTS auth_manage_wbs ON public.wbs_nodes;
CREATE POLICY wbs_read_scoped ON public.wbs_nodes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = wbs_nodes.project_id
        AND p.tenant_id = (public.current_person()).tenant_id
    )
  );
CREATE POLICY wbs_insert_scoped ON public.wbs_nodes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_project_permission(project_id, 'projectSetup.wbs', 'edit'));
CREATE POLICY wbs_update_scoped ON public.wbs_nodes
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'projectSetup.wbs', 'edit'))
  WITH CHECK (public.has_project_permission(project_id, 'projectSetup.wbs', 'edit'));
CREATE POLICY wbs_delete_scoped ON public.wbs_nodes
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'projectSetup.wbs', 'edit'));

-- 8h. Checklist Templates & Invite Codes (Remove anon read/update on invite_codes)
DROP POLICY IF EXISTS auth_read_templates ON public.checklist_templates;
DROP POLICY IF EXISTS auth_manage_templates ON public.checklist_templates;
CREATE POLICY templates_read_tenant ON public.checklist_templates
  FOR SELECT TO authenticated
  USING (tenant_id = (public.current_person()).tenant_id);
CREATE POLICY templates_admin_insert ON public.checklist_templates
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY templates_admin_update ON public.checklist_templates
  FOR UPDATE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id)
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);
CREATE POLICY templates_admin_delete ON public.checklist_templates
  FOR DELETE TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);

DROP POLICY IF EXISTS invite_verify_read ON public.invite_codes;
DROP POLICY IF EXISTS invite_manage_auth ON public.invite_codes;
DROP POLICY IF EXISTS invite_mark_used_anon ON public.invite_codes;
CREATE POLICY invites_admin_only ON public.invite_codes
  FOR ALL TO authenticated
  USING (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id)
  WITH CHECK (public.is_active_admin() AND tenant_id = (public.current_person()).tenant_id);

-- 8i. Delegations
DROP POLICY IF EXISTS auth_manage_delegations ON public.delegations;
CREATE POLICY delegations_read_scoped ON public.delegations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = delegations.project_id
        AND p.tenant_id = (public.current_person()).tenant_id
    )
  );
CREATE POLICY delegations_insert_scoped ON public.delegations
  FOR INSERT TO authenticated
  WITH CHECK (public.has_project_permission(project_id, 'quality.qcQueue', 'admin'));
CREATE POLICY delegations_update_scoped ON public.delegations
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.qcQueue', 'admin'))
  WITH CHECK (public.has_project_permission(project_id, 'quality.qcQueue', 'admin'));
CREATE POLICY delegations_delete_scoped ON public.delegations
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.qcQueue', 'admin'));

-- 8j. RFIs (Project + Tenant + Group Permission + Contractor Isolation)
DROP POLICY IF EXISTS rfi_select_policy ON public.rfis;
DROP POLICY IF EXISTS rfi_insert_contractor ON public.rfis;
DROP POLICY IF EXISTS rfi_update_scoped ON public.rfis;
DROP POLICY IF EXISTS admin_delete_rfis ON public.rfis;

CREATE POLICY rfi_select_scoped ON public.rfis
  FOR SELECT TO authenticated
  USING (
    public.has_project_permission(project_id, 'quality.rfi', 'view')
    AND (
      (public.current_person()).role NOT IN ('contractor_engineer', 'pm_contractor')
      OR contractor_org_id = (public.current_person()).org_id
    )
  );

CREATE POLICY rfi_insert_scoped ON public.rfis
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_project_permission(project_id, 'quality.rfi', 'create')
    AND (
      public.is_active_admin()
      OR contractor_org_id = (public.current_person()).org_id
    )
  );

CREATE POLICY rfi_update_scoped ON public.rfis
  FOR UPDATE TO authenticated
  USING (
    public.has_project_permission(project_id, 'quality.rfi', 'edit')
    OR public.has_project_permission(project_id, 'quality.qcQueue', 'edit')
  );

CREATE POLICY rfi_delete_scoped ON public.rfis
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.rfi', 'delete'));

DROP POLICY IF EXISTS rfi_rev_update ON public.rfi_revisions;
CREATE POLICY rfi_rev_update ON public.rfi_revisions
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.rfis r
      WHERE r.id = rfi_id
        AND (
          public.has_project_permission(r.project_id, 'quality.rfi', 'edit')
          OR public.has_project_permission(r.project_id, 'quality.qcQueue', 'edit')
        )
    )
    AND (
      is_locked = false
      OR EXISTS (
        SELECT 1 FROM public.rfis r
        WHERE r.id = rfi_id
          AND public.has_project_permission(r.project_id, 'quality.qcQueue', 'admin')
      )
    )
  );

-- 8k. Cube Settings & Cube Samples (Supports 'employee' in Cube/QC groups!)
DROP POLICY IF EXISTS cube_settings_select ON public.cube_settings;
DROP POLICY IF EXISTS cube_settings_manage ON public.cube_settings;
CREATE POLICY cube_settings_read_scoped ON public.cube_settings
  FOR SELECT TO authenticated
  USING (public.has_project_permission(project_id, 'quality.cube', 'view'));
CREATE POLICY cube_settings_insert_scoped ON public.cube_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.has_project_permission(project_id, 'quality.cube', 'admin') OR public.has_project_permission(project_id, 'projectSetup.qualitySla', 'edit'));
CREATE POLICY cube_settings_update_scoped ON public.cube_settings
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.cube', 'admin') OR public.has_project_permission(project_id, 'projectSetup.qualitySla', 'edit'))
  WITH CHECK (public.has_project_permission(project_id, 'quality.cube', 'admin') OR public.has_project_permission(project_id, 'projectSetup.qualitySla', 'edit'));
CREATE POLICY cube_settings_delete_scoped ON public.cube_settings
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.cube', 'admin') OR public.has_project_permission(project_id, 'projectSetup.qualitySla', 'edit'));

DROP POLICY IF EXISTS cube_samples_select ON public.cube_samples;
DROP POLICY IF EXISTS cube_samples_manage ON public.cube_samples;
CREATE POLICY cube_samples_read_scoped ON public.cube_samples
  FOR SELECT TO authenticated
  USING (
    public.has_project_permission(project_id, 'quality.cube', 'view')
    AND (
      (public.current_person()).role NOT IN ('contractor_engineer', 'pm_contractor')
      OR contractor_org_id = (public.current_person()).org_id
    )
  );

CREATE POLICY cube_samples_insert_scoped ON public.cube_samples
  FOR INSERT TO authenticated
  WITH CHECK (public.has_project_permission(project_id, 'quality.cube', 'create'));

CREATE POLICY cube_samples_update_scoped ON public.cube_samples
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.cube', 'edit'));

CREATE POLICY cube_samples_delete_scoped ON public.cube_samples
  FOR DELETE TO authenticated
  USING (public.has_project_permission(project_id, 'quality.cube', 'delete'));

-- 8l. Revoke anonymous table grants (authenticated uses RLS; invite signup uses RPC)
REVOKE ALL ON TABLE
  public.organizations,
  public.company_people,
  public.projects,
  public.project_members,
  public.project_groups,
  public.wbs_nodes,
  public.checklist_templates,
  public.invite_codes,
  public.rfis,
  public.rfi_revisions,
  public.rfi_audit_events,
  public.delegations
FROM anon;
