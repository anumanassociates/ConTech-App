-- 011_fix_projects_members_rls_recursion.sql
-- Breaks the mutual RLS cycle between public.projects (projects_read_scoped)
-- and public.project_members (members_read_scoped) using a SECURITY DEFINER helper.

CREATE OR REPLACE FUNCTION public.is_project_member_or_admin(p_project_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_person public.company_people;
  v_proj_tenant uuid;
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

  RETURN EXISTS (
    SELECT 1 FROM public.project_members pm
    WHERE pm.project_id = p_project_id
      AND pm.person_id = v_person.id
      AND pm.active = true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_project_member_or_admin(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_project_member_or_admin(uuid) TO authenticated;

DROP POLICY IF EXISTS projects_read_scoped ON public.projects;
CREATE POLICY projects_read_scoped ON public.projects
  FOR SELECT TO authenticated
  USING (public.is_project_member_or_admin(id));
