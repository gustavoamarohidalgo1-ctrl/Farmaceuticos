create table if not exists media_document_revocations (
  id text primary key,
  upload_id text not null references uploads(id),
  reason text not null default '',
  revoked_by text references users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_media_document_revocations_upload
  on media_document_revocations(upload_id, created_at desc);
