create table if not exists observability_snapshots (
  id text primary key,
  summary jsonb not null default '{}'::jsonb,
  alerts jsonb not null default '[]'::jsonb,
  thresholds jsonb not null default '{}'::jsonb,
  metrics jsonb not null default '{}'::jsonb,
  readiness jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_observability_snapshots_created
  on observability_snapshots(created_at desc);
