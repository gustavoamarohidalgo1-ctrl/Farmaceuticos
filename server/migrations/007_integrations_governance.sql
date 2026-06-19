create table if not exists payment_providers (
  id text primary key,
  name text not null,
  mode text not null default 'sandbox',
  active boolean not null default true,
  supports_tokenization boolean not null default true,
  supports_webhooks boolean not null default true,
  supports_refunds boolean not null default true,
  settlement_delay_days integer not null default 2,
  public_key_masked text not null default '',
  updated_at timestamptz
);

create table if not exists payment_tokens (
  id text primary key,
  user_id text references users(id),
  provider text not null,
  token text not null,
  brand text not null default '',
  last4 text not null,
  exp_month text not null default '',
  exp_year text not null default '',
  status text not null default 'Activa',
  created_at timestamptz not null default now()
);

create table if not exists refunds (
  id text primary key,
  order_id text references orders(id),
  provider text not null,
  amount numeric(12, 2) not null,
  currency text not null default 'PEN',
  reason text not null default '',
  status text not null default 'Solicitado',
  requested_by text references users(id),
  provider_reference text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists payment_reconciliations (
  id text primary key,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists digital_certificates (
  id text primary key,
  name text not null,
  owner text not null default '',
  serial_number text not null,
  expires_at timestamptz,
  status text not null default 'Activo',
  provider text not null default 'local',
  created_at timestamptz not null default now()
);

create table if not exists digital_signatures (
  id text primary key,
  resource_type text not null,
  resource_id text not null,
  certificate_id text references digital_certificates(id),
  signed_by text references users(id),
  legal_trace text not null default '',
  digest text not null,
  status text not null default 'Firmado',
  created_at timestamptz not null default now()
);

create table if not exists delivery_zones (
  id text primary key,
  name text not null,
  branch_id text references branches(id),
  delivery_user_ids jsonb not null default '[]'::jsonb,
  delivery_fee numeric(10, 2) not null default 0,
  active boolean not null default true,
  polygon jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists delivery_route_alerts (
  id text primary key,
  type text not null,
  order_id text references orders(id),
  severity text not null default 'warning',
  message text not null,
  location jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists cold_chain_logs (
  id text primary key,
  order_id text references orders(id),
  product_ids jsonb not null default '[]'::jsonb,
  temperature_c numeric(6, 2) not null,
  min_temperature numeric(6, 2) not null default 2,
  max_temperature numeric(6, 2) not null default 8,
  evidence jsonb,
  status text not null,
  recorded_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists psychotropic_ledger (
  id text primary key,
  correlative text not null,
  order_id text references orders(id),
  product_id text references products(id),
  product_name text not null,
  quantity integer not null default 0,
  patient_name text not null default '',
  patient_document text not null default '',
  pharmacist_id text references users(id),
  double_validation_required boolean not null default true,
  second_validator_id text references users(id),
  status text not null default 'Pendiente doble validacion',
  created_at timestamptz not null default now(),
  validated_at timestamptz
);

create table if not exists pharmacovigilance_reports (
  id text primary key,
  product_id text references products(id),
  product_name text not null,
  order_id text references orders(id),
  patient_user_id text references users(id),
  severity text not null,
  reaction text not null default '',
  follow_up_status text not null default 'Abierto',
  notes text not null default '',
  reported_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists digital_consents (
  id text primary key,
  user_id text references users(id),
  type text not null,
  version text not null,
  status text not null default 'Otorgado',
  channel text not null default 'app',
  text_hash text not null,
  created_by text references users(id),
  created_at timestamptz not null default now(),
  revoked_by text references users(id),
  revoked_at timestamptz
);

create table if not exists employee_invitations (
  id text primary key,
  email text not null,
  role text not null,
  branch_id text references branches(id),
  token_hash text not null,
  status text not null default 'Pendiente',
  invited_by text references users(id),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists laboratory_integrations (
  id text primary key,
  name text not null,
  active boolean not null default true,
  catalog jsonb not null default '[]'::jsonb,
  promotions jsonb not null default '[]'::jsonb,
  availability jsonb not null default '{}'::jsonb,
  price_list jsonb not null default '{}'::jsonb,
  updated_at timestamptz
);

create table if not exists laboratory_orders (
  id text primary key,
  lab_id text references laboratory_integrations(id),
  items jsonb not null default '[]'::jsonb,
  status text not null default 'Solicitado',
  requested_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists marketplace_sellers (
  id text primary key,
  name text not null,
  commission_percent numeric(6, 2) not null default 8,
  active boolean not null default true,
  catalog_product_ids jsonb not null default '[]'::jsonb,
  stock jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists partner_api_keys (
  id text primary key,
  partner_name text not null,
  key_prefix text not null,
  key_hash text not null,
  scopes jsonb not null default '[]'::jsonb,
  rate_limit_per_minute integer not null default 60,
  active boolean not null default true,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists partner_api_logs (
  id text primary key,
  partner_key_id text references partner_api_keys(id),
  partner_name text not null,
  method text not null,
  path text not null,
  status integer not null default 200,
  created_at timestamptz not null default now()
);

create table if not exists data_warehouse_snapshots (
  id text primary key,
  snapshot jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now()
);

create table if not exists abac_policies (
  id text primary key,
  name text not null,
  resource text not null,
  action text not null,
  effect text not null,
  conditions jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists policy_decision_log (
  id text primary key,
  user_id text references users(id),
  role text not null,
  resource text not null,
  action text not null,
  decision text not null,
  reason text not null,
  matched_policy_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists outbox_events (
  id text primary key,
  type text not null,
  domain text not null default 'general',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  next_run_at timestamptz,
  processed_at timestamptz
);

create table if not exists dead_letter_events (
  id text primary key,
  type text not null,
  domain text not null default 'general',
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  moved_at timestamptz not null default now()
);

create table if not exists data_catalog (
  id text primary key,
  dataset text not null,
  owner text not null,
  classification text not null,
  access_policy text not null default 'least_privilege',
  retention_days integer not null default 365,
  active boolean not null default true,
  updated_at timestamptz
);

alter table products add column if not exists refrigerated boolean not null default false;
alter table products add column if not exists cold_chain_required boolean not null default false;
alter table products add column if not exists temperature_min numeric(6, 2);
alter table products add column if not exists temperature_max numeric(6, 2);
alter table orders add column if not exists delivery_zone_id text;
alter table orders add column if not exists delivery_zone_name text;
