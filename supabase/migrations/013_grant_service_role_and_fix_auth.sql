-- 013_grant_service_role_and_fix_auth.sql
-- 1. Grants full table, sequence, schema, and RPC execution privileges to service_role
--    (restoring server-side API routes /api/admin/* and /api/auth/redeem-invite).
-- 2. Updates redeem_invite_signup to safely link/activate an existing unlinked company_people row.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

GRANT EXECUTE ON FUNCTION public.verify_invite_code(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_invite_signup(text, text, text, text, text, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_person() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_project_permission(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_project_member_or_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.link_my_auth_person() TO authenticated, service_role;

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
  v_existing public.company_people;
  v_person_id uuid := gen_random_uuid();
  v_member_id uuid := gen_random_uuid();
  v_emp_count int;
  v_clean_email text := lower(trim(p_email));
BEGIN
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

  SELECT * INTO v_existing
  FROM public.company_people
  WHERE lower(email) = v_clean_email
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.tenant_id <> v_inv.tenant_id THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Email already belongs to another company tenant.');
    END IF;
    v_person_id := v_existing.id;
    UPDATE public.company_people
    SET auth_user_id = p_auth_user_id,
        first_name = COALESCE(NULLIF(trim(p_first_name), ''), first_name),
        last_name = COALESCE(NULLIF(trim(p_last_name), ''), last_name),
        phone = COALESCE(NULLIF(trim(p_phone), ''), phone),
        status = 'Active'
    WHERE id = v_person_id;
  ELSE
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
  END IF;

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
