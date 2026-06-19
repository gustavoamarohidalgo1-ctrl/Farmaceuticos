create table if not exists retention_runs (
  id text primary key,
  actor_id text,
  actor_role text,
  days integer not null,
  confirm_delete boolean not null default false,
  matched integer not null default 0,
  deleted integer not null default 0,
  dry_run boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_retention_runs_created on retention_runs(created_at desc);

create table if not exists media_token_revocations (
  id text primary key,
  token_id text not null unique,
  upload_id text,
  reason text not null default '',
  revoked_by text references users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_media_token_revocations_upload on media_token_revocations(upload_id);
create index if not exists idx_sensitive_access_actor_created on sensitive_access_log(actor_id, created_at desc);
create index if not exists idx_sensitive_access_resource_created on sensitive_access_log(resource_type, created_at desc);
create index if not exists idx_privacy_alerts_created on privacy_alerts(created_at desc);
create index if not exists idx_digital_consents_user_status on digital_consents(user_id, status);
