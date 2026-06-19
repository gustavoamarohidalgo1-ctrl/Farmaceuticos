create table if not exists users (
  id text primary key,
  role text not null check (role in ('client', 'admin', 'delivery', 'pharmacist', 'cashier', 'warehouse', 'supervisor')),
  email text not null unique,
  password_hash text not null,
  customer jsonb not null default '{}'::jsonb,
  branch_id text,
  permissions jsonb not null default '[]'::jsonb,
  shift text,
  failed_login_count integer not null default 0,
  locked_until timestamptz,
  password_reset jsonb,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists branches (
  id text primary key,
  name text not null,
  address text not null,
  phone text,
  latitude numeric(10, 7),
  longitude numeric(10, 7),
  coverage_km numeric(8, 2),
  active boolean not null default true
);

create table if not exists products (
  id text primary key,
  name text not null,
  category text not null,
  description text not null default '',
  symptoms jsonb not null default '[]'::jsonb,
  active_ingredient text not null default '',
  laboratory text not null default '',
  indications text not null default '',
  warnings text not null default '',
  price numeric(10, 2) not null check (price > 0),
  cost numeric(10, 2),
  barcode text,
  stock integer not null check (stock >= 0),
  reserved_stock integer not null default 0 check (reserved_stock >= 0),
  badge text not null default 'Nuevo',
  promo text not null default '',
  image text not null default '',
  featured boolean not null default false,
  offer boolean not null default false,
  best_seller boolean not null default false,
  requires_prescription boolean not null default false,
  controlled boolean not null default false,
  min_stock integer not null default 5,
  supplier_id text,
  updated_at timestamptz not null default now()
);

create table if not exists branch_inventory (
  id text primary key,
  branch_id text not null references branches(id),
  product_id text not null references products(id),
  stock integer not null default 0,
  reserved_stock integer not null default 0,
  unique(branch_id, product_id)
);

create table if not exists coupons (
  code text primary key,
  type text not null check (type in ('percent', 'fixed')),
  value numeric(10, 2) not null,
  min_subtotal numeric(10, 2) not null default 0,
  applies_to_category text,
  max_uses integer,
  max_uses_per_user integer,
  usage_count integer not null default 0,
  used_by jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  expires_at timestamptz
);

create table if not exists promotions (
  id text primary key,
  name text not null,
  type text not null default 'category_percent',
  product_ids jsonb not null default '[]'::jsonb,
  category text,
  laboratory text,
  branch_ids jsonb not null default '[]'::jsonb,
  buy_quantity integer not null default 1,
  get_quantity integer not null default 1,
  percent numeric(5, 2) not null default 0,
  discount_type text not null default 'fixed',
  discount_value numeric(10, 2) not null default 0,
  min_items integer not null default 1,
  discount_percent numeric(5, 2) not null default 0,
  start_at timestamptz,
  end_at timestamptz,
  hours jsonb,
  days_of_week jsonb not null default '[]'::jsonb,
  active boolean not null default true
);

create table if not exists uploads (
  id text primary key,
  type text not null check (type in ('prescription', 'payment', 'delivery')),
  user_id text not null references users(id),
  file_name text not null,
  original_name text,
  mime_type text not null,
  size integer not null,
  private_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id text primary key,
  user_id text not null references users(id),
  customer jsonb not null,
  date text not null,
  status text not null,
  inventory_status text not null,
  payment_method text not null,
  payment_status text not null,
  payment_provider text,
  payment_intent jsonb,
  payment_lifecycle_status text,
  payment_proof jsonb,
  branch_id text,
  branch_name text,
  delivery_user_id text,
  location jsonb,
  distance_km numeric(8, 2),
  delivery_option text not null,
  delivery_estimate text,
  delivery_cost numeric(10, 2) not null default 0,
  subtotal numeric(10, 2) not null,
  discount numeric(10, 2) not null default 0,
  coupon jsonb,
  total numeric(10, 2) not null,
  receipt text not null,
  requires_prescription boolean not null default false,
  prescription_status text not null,
  prescription jsonb,
  pharmacist_note text,
  cancel_reason text,
  delivery_proof jsonb,
  delivery_location_history jsonb not null default '[]'::jsonb,
  items jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists support_tickets (
  id text primary key,
  user_id text not null references users(id),
  order_id text,
  subject text not null,
  message text not null,
  status text not null default 'Abierto',
  replies jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists loyalty_accounts (
  id text primary key,
  user_id text not null unique references users(id),
  points integer not null default 0,
  tier text not null default 'Bronce',
  history jsonb not null default '[]'::jsonb
);

create table if not exists invoices (
  id text primary key,
  order_id text not null references orders(id),
  type text not null,
  document_number text,
  series text not null,
  number text not null,
  total numeric(10, 2) not null,
  customer jsonb not null,
  items jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists suppliers (
  id text primary key,
  name text not null,
  ruc text,
  phone text,
  email text
);

create table if not exists batches (
  id text primary key,
  product_id text not null references products(id),
  branch_id text references branches(id),
  lot_number text not null,
  expires_at date not null,
  quantity integer not null default 0,
  supplier_id text references suppliers(id)
);

create table if not exists purchase_orders (
  id text primary key,
  supplier_id text references suppliers(id),
  branch_id text references branches(id),
  status text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists push_tokens (
  id text primary key,
  user_id text not null references users(id),
  token text not null unique,
  platform text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists refresh_tokens (
  id text primary key,
  user_id text not null references users(id),
  token_hash text not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists notifications (
  id text primary key,
  user_id text not null references users(id),
  title text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  created_at timestamptz not null default now()
);

create table if not exists payment_events (
  id text primary key,
  provider text not null,
  order_id text not null,
  status text,
  lifecycle_status text,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists audit_log (
  id text primary key,
  actor_id text not null,
  actor_role text not null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists cash_sessions (
  id text primary key,
  branch_id text references branches(id),
  opened_by text references users(id),
  closed_by text references users(id),
  status text not null,
  opening_amount numeric(10, 2) not null default 0,
  expected_amount numeric(10, 2) not null default 0,
  closing_amount numeric(10, 2),
  difference numeric(10, 2),
  entries jsonb not null default '[]'::jsonb,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists controlled_ledger (
  id text primary key,
  order_id text not null references orders(id),
  product_id text not null references products(id),
  product_name text not null,
  quantity integer not null,
  patient_name text,
  patient_document text,
  prescription_reference text,
  pharmacist_id text references users(id),
  pharmacist_name text,
  status text not null,
  created_at timestamptz not null default now()
);

create table if not exists regulated_alerts (
  id text primary key,
  user_id text references users(id),
  order_id text references orders(id),
  severity text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists crm_campaigns (
  id text primary key,
  name text not null,
  channel text not null,
  segment text not null,
  message text not null,
  status text not null,
  created_at timestamptz not null default now()
);

create table if not exists medication_reminders (
  id text primary key,
  user_id text not null references users(id),
  product_name text not null,
  schedule text not null,
  next_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists offline_sync (
  id text primary key,
  user_id text not null references users(id),
  operations jsonb not null default '[]'::jsonb,
  status text not null,
  applied jsonb not null default '[]'::jsonb,
  conflicts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists sunat_documents (
  id text primary key,
  invoice_id text not null references invoices(id),
  status text not null,
  xml_url text,
  cdr_url text,
  pdf_url text,
  provider_response jsonb not null default '{}'::jsonb,
  cancel_reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_user_id on orders(user_id);
create index if not exists idx_orders_status on orders(status);
create index if not exists idx_products_barcode on products(barcode);
create index if not exists idx_branch_inventory_product_branch on branch_inventory(product_id, branch_id);
create index if not exists idx_refresh_tokens_user_id on refresh_tokens(user_id);
