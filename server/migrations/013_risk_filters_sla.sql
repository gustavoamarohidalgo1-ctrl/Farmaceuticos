alter table risk_resolutions add column if not exists due_at timestamptz;
alter table risk_resolutions add column if not exists resolved_at timestamptz;
alter table risk_resolutions add column if not exists updated_at timestamptz;

create table if not exists risk_saved_filters (
  id text primary key,
  user_id text references users(id),
  name text not null,
  filters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_risk_saved_filters_user on risk_saved_filters(user_id, updated_at desc);
