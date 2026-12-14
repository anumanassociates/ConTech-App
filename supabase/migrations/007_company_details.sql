-- 007: Company Details (logo, address, contact) on organizations

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS contact text;

DROP POLICY IF EXISTS auth_manage_orgs ON public.organizations;
CREATE POLICY auth_manage_orgs ON public.organizations
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
