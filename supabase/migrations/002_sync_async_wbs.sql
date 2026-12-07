-- ============================================================================
-- Migration 002: Synchronous & Asynchronous (Asymmetric) WBS Support
-- Supports up to 6 hierarchy levels, parallel/sequential workstreams,
-- optional per-node allow_rfi, and WBS path references on RFI revisions.
-- ============================================================================

alter table public.projects
  add column if not exists wbs_mode text not null default 'hybrid';

alter table public.projects drop constraint if exists projects_wbs_mode_check;
alter table public.projects
  add constraint projects_wbs_mode_check
  check (wbs_mode in ('synchronous', 'asynchronous', 'hybrid'));

alter table public.projects drop constraint if exists projects_schedule_type_check;
alter table public.projects
  add constraint projects_schedule_type_check
  check (schedule_type in ('Blank WBS', 'Standard Residential', 'Asymmetric Infrastructure'));

alter table public.wbs_nodes drop constraint if exists wbs_nodes_level_type_check;

alter table public.wbs_nodes
  add column if not exists code text not null default '',
  add column if not exists depth int not null default 1,
  add column if not exists execution_mode text not null default 'parallel',
  add column if not exists stream_group text,
  add column if not exists allow_rfi boolean not null default false,
  add column if not exists sort_order int not null default 0;

alter table public.wbs_nodes drop constraint if exists wbs_nodes_depth_check;
alter table public.wbs_nodes
  add constraint wbs_nodes_depth_check
  check (depth >= 1 and depth <= 6);

alter table public.wbs_nodes drop constraint if exists wbs_nodes_execution_mode_check;
alter table public.wbs_nodes
  add constraint wbs_nodes_execution_mode_check
  check (execution_mode in ('parallel', 'sequential'));

alter table public.rfi_revisions
  add column if not exists wbs_node_id uuid references public.wbs_nodes(id) on delete set null,
  add column if not exists wbs_path text;

alter table public.rfi_revisions
  alter column floor set default '';
