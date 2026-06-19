create table if not exists adherence_programs (
  id text primary key,
  user_id text references users(id),
  condition text not null default '',
  products jsonb not null default '[]'::jsonb,
  status text not null default 'Activo',
  created_at timestamptz not null default now()
);

create table if not exists subscriptions (
  id text primary key,
  user_id text references users(id),
  items jsonb not null default '[]'::jsonb,
  cadence_days integer not null default 30,
  status text not null default 'Activa',
  payment_method text not null default '',
  next_run_at timestamptz,
  reminder_days_before integer not null default 3,
  created_at timestamptz not null default now()
);

create table if not exists whatsapp_conversations (
  id text primary key,
  user_id text references users(id),
  phone text not null,
  tags jsonb not null default '[]'::jsonb,
  status text not null default 'Abierta',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists whatsapp_templates (
  id text primary key,
  event text not null,
  title text not null,
  body text not null,
  active boolean not null default true
);

create table if not exists internal_chats (
  id text primary key,
  order_id text references orders(id),
  participants jsonb not null default '[]'::jsonb,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists ocr_scans (
  id text primary key,
  upload_id text,
  raw_text text not null default '',
  detected_product_id text,
  detected_medicine text,
  prescription_date text,
  doctor text,
  legibility text,
  confidence numeric(4, 2),
  created_at timestamptz not null default now()
);

create table if not exists product_monographs (
  id text primary key,
  product_id text references products(id),
  monograph text not null default '',
  contraindications text not null default '',
  reference_dose text not null default '',
  warnings text not null default '',
  updated_at timestamptz
);

create table if not exists loyalty_redemptions (
  id text primary key,
  user_id text references users(id),
  points integer not null default 0,
  benefit text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists warranty_claims (
  id text primary key,
  order_id text references orders(id),
  product_id text references products(id),
  status text not null default 'Abierta',
  description text not null default '',
  evidence jsonb not null default '[]'::jsonb,
  resolution text not null default '',
  created_by text references users(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists complaint_book (
  id text primary key,
  user_id text references users(id),
  order_id text references orders(id),
  type text not null,
  status text not null default 'Abierto',
  description text not null,
  deadline_at timestamptz,
  responsible_id text references users(id),
  resolution text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists companies (
  id text primary key,
  legal_name text not null,
  ruc text not null,
  fiscal_address text not null default '',
  active boolean not null default true,
  settings jsonb not null default '{}'::jsonb
);

create table if not exists accounting_exports (
  id text primary key,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists documents (
  id text primary key,
  title text not null,
  type text not null,
  owner_type text not null default '',
  owner_id text not null default '',
  expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists help_articles (
  id text primary key,
  title text not null,
  category text not null,
  body text not null,
  version integer not null default 1,
  active boolean not null default true,
  updated_at timestamptz
);

create table if not exists training_sessions (
  id text primary key,
  created_by text references users(id),
  status text not null default 'Activa',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists event_queue (
  id text primary key,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists background_jobs (
  id text primary key,
  type text not null,
  status text not null default 'queued',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  run_at timestamptz
);

create table if not exists internal_webhooks (
  id text primary key,
  event text not null,
  target_url text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists api_contracts (
  id text primary key,
  domain text not null,
  version text not null,
  path text not null,
  events jsonb not null default '[]'::jsonb
);

alter table suppliers add column if not exists lead_time_days integer not null default 0;
alter table suppliers add column if not exists commercial_terms text not null default '';
alter table suppliers add column if not exists score numeric(6, 2);

alter table products add column if not exists warranty_days integer not null default 0;
alter table products add column if not exists company_id text;
alter table products add column if not exists tax_exempt boolean not null default false;
