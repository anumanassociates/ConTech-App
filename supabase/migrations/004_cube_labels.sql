-- Optional Cube 1, 2, 3 labels (e.g. ["PL78", "PL 79", "PL 80"])
alter table public.cube_samples
  add column if not exists cube_labels jsonb not null default '[]'::jsonb;
