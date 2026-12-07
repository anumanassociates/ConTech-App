-- ============================================================================
-- Optional Demo Seed Data for SiteCheck RFI (Run AFTER schema.sql)
-- ============================================================================

insert into public.organizations (id, name, type) values
  ('11111111-1111-1111-1111-111111111101', 'Anuman PMC / QC Team', 'qc_team'),
  ('11111111-1111-1111-1111-111111111102', 'Apex Infra', 'contractor'),
  ('11111111-1111-1111-1111-111111111103', 'VoltMech MEP', 'contractor')
on conflict do nothing;

insert into public.projects (id, code, name, client_name, location, currency, schedule_type, wbs_mode, start_date, end_date, pm_name) values
  ('22222222-2222-2222-2222-222222222201', 'Anuman', 'Residential project', 'Anuman', 'Pune', 'INR', 'Standard Residential', 'hybrid', '2026-12-01', '2028-03-31', 'Ankita Verma'),
  ('22222222-2222-2222-2222-222222222202', 'PRJ-ML4', 'Metro Line 4 — Viaduct', 'PMC', 'Mumbai', 'INR', 'Asymmetric Infrastructure', 'asynchronous', '2026-08-15', '2028-11-30', 'Sarah Chen')
on conflict do nothing;

insert into public.invite_codes (code, project_id, org_id, role, expires_at) values
  ('APEX-RES-2026', '22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111102', 'contractor_engineer', now() + interval '90 days'),
  ('QC-RES-2026',   '22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'qc_inspector', now() + interval '90 days')
on conflict (code) do nothing;
