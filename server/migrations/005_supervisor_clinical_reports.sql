alter table customer_profiles add column if not exists allergies jsonb not null default '[]'::jsonb;
alter table customer_profiles add column if not exists current_medications jsonb not null default '[]'::jsonb;
alter table customer_profiles add column if not exists conditions jsonb not null default '[]'::jsonb;
alter table customer_profiles add column if not exists pharmacy_warnings jsonb not null default '[]'::jsonb;
alter table customer_profiles add column if not exists sensitive_data_consent boolean not null default false;

create table if not exists drug_interactions (
  id text primary key,
  ingredients jsonb not null default '[]'::jsonb,
  severity text not null default 'warning',
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists substitution_approvals (
  id text primary key,
  order_id text references orders(id),
  original_product_id text references products(id),
  substitute_product_id text references products(id),
  reason text not null default '',
  approved_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists incidents (
  id text primary key,
  order_id text references orders(id),
  type text not null,
  severity text not null default 'media',
  status text not null default 'Abierta',
  description text not null default '',
  escalated_to text references users(id),
  created_by text references users(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists pending_approvals (
  id text primary key,
  type text not null,
  status text not null default 'Pendiente',
  payload jsonb not null default '{}'::jsonb,
  requested_by text references users(id),
  resolved_by text references users(id),
  resolution_note text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists alert_rules (
  id text primary key,
  type text not null,
  config jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists employee_schedules (
  id text primary key,
  user_id text references users(id),
  branch_id text,
  role text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists shift_assignments (
  id text primary key,
  user_id text references users(id),
  branch_id text,
  shift_id text,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists app_settings (
  id text primary key default 'default',
  settings jsonb not null default '{}'::jsonb,
  updated_by text references users(id),
  updated_at timestamptz
);

create table if not exists external_audit_exports (
  id text primary key,
  requested_by text references users(id),
  scope text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_created_at on orders(created_at);
create index if not exists idx_orders_status on orders(status);
create index if not exists idx_orders_branch_id on orders(branch_id);
create index if not exists idx_products_category on products(category);
create index if not exists idx_audit_log_created_at on audit_log(created_at);
