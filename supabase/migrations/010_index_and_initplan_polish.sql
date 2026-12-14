-- 010_index_and_initplan_polish.sql
-- Adds covering indexes for tenant_id FKs and wraps auth.jwt() in (select ...) for initplan caching.

CREATE INDEX IF NOT EXISTS idx_checklist_templates_tenant_id
  ON public.checklist_templates(tenant_id);

CREATE INDEX IF NOT EXISTS idx_invite_codes_tenant_id
  ON public.invite_codes(tenant_id);

DROP POLICY IF EXISTS people_read_tenant ON public.company_people;
CREATE POLICY people_read_tenant ON public.company_people
  FOR SELECT TO authenticated
  USING (
    tenant_id = (public.current_person()).tenant_id
    OR lower(email) = lower((select auth.jwt()) ->> 'email')
  );
