alter table adherence_programs add column if not exists created_by text references users(id);
alter table subscriptions add column if not exists updated_at timestamptz;
alter table medication_reminders add column if not exists updated_at timestamptz;
alter table sunat_documents add column if not exists provider text;
alter table sunat_documents add column if not exists mode text;
alter table sunat_documents add column if not exists tributary_status text;
alter table sunat_documents add column if not exists cdr_hash text;
alter table sunat_documents add column if not exists created_by text references users(id);

create table if not exists sunat_provider_config (
  id text primary key default 'default',
  provider text not null default 'proveedor-autorizado-demo',
  mode text not null default 'sandbox',
  active boolean not null default true,
  supports_xml boolean not null default true,
  supports_cdr boolean not null default true,
  supports_pdf boolean not null default true,
  supports_voids boolean not null default true,
  supports_credit_notes boolean not null default true,
  last_sync_at timestamptz,
  updated_by text references users(id),
  updated_at timestamptz not null default now()
);

create table if not exists sunat_adjustment_notes (
  id text primary key,
  sunat_document_id text references sunat_documents(id),
  invoice_id text references invoices(id),
  type text not null,
  reason text not null default '',
  amount numeric(10, 2) not null default 0,
  status text not null default 'Pendiente envio',
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists risk_resolutions (
  id text primary key,
  risk_type text not null,
  risk_id text not null,
  status text not null default 'Atendido',
  responsible_id text references users(id),
  comment text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists media_user_revocations (
  id text primary key,
  user_id text references users(id),
  upload_type text not null default '',
  reason text not null default '',
  revoked_by text references users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_adherence_programs_user on adherence_programs(user_id);
create index if not exists idx_subscriptions_user_status on subscriptions(user_id, status);
create index if not exists idx_medication_reminders_user_active on medication_reminders(user_id, active);
create index if not exists idx_sunat_documents_invoice on sunat_documents(invoice_id);
create index if not exists idx_digital_signatures_resource on digital_signatures(resource_type, resource_id);
create index if not exists idx_risk_resolutions_risk on risk_resolutions(risk_type, risk_id);
create index if not exists idx_media_user_revocations_user on media_user_revocations(user_id, upload_type, created_at);
