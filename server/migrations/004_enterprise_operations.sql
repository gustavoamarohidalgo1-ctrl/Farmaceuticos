alter table users add column if not exists two_factor jsonb not null default '{}'::jsonb;
alter table users add column if not exists device_sessions jsonb not null default '[]'::jsonb;

alter table orders add column if not exists source text not null default 'app';
alter table orders add column if not exists channel text not null default 'delivery';
alter table orders add column if not exists delivery_location_history jsonb not null default '[]'::jsonb;

alter table products add column if not exists average_cost numeric(10, 2);
alter table products add column if not exists last_cost numeric(10, 2);

create table if not exists price_rules (
  id text primary key,
  product_id text not null references products(id),
  branch_id text,
  channel text,
  customer_id text,
  type text not null default 'fixed',
  price numeric(10, 2),
  value numeric(10, 2),
  reason text not null default '',
  active boolean not null default true,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists price_change_requests (
  id text primary key,
  product_id text not null references products(id),
  previous_price numeric(10, 2) not null default 0,
  next_price numeric(10, 2) not null default 0,
  reason text not null default '',
  status text not null default 'Pendiente',
  requested_by text references users(id),
  approved_by text references users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists price_history (
  id text primary key,
  product_id text not null references products(id),
  previous_price numeric(10, 2) not null default 0,
  next_price numeric(10, 2) not null default 0,
  reason text not null default '',
  changed_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists cash_shifts (
  id text primary key,
  branch_id text,
  cashier_id text references users(id),
  supervisor_id text references users(id),
  status text not null default 'Abierta',
  opening_amount numeric(10, 2) not null default 0,
  expected_amount numeric(10, 2) not null default 0,
  counted_amount numeric(10, 2),
  difference numeric(10, 2),
  denominations jsonb not null default '{}'::jsonb,
  entries jsonb not null default '[]'::jsonb,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists internal_tasks (
  id text primary key,
  title text not null,
  area text not null default 'farmacia',
  priority text not null default 'media',
  status text not null default 'Pendiente',
  assignee_id text references users(id),
  due_at timestamptz,
  comments jsonb not null default '[]'::jsonb,
  created_by text references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists delivery_tracking (
  id text primary key,
  order_id text references orders(id),
  delivery_user_id text references users(id),
  status text not null default 'En camino',
  location jsonb,
  created_at timestamptz not null default now()
);

create table if not exists sensitive_access_log (
  id text primary key,
  actor_id text,
  actor_role text,
  resource_type text not null,
  resource_id text not null,
  subject_user_id text,
  action text not null default 'read',
  ip text,
  user_agent text,
  request_id text,
  created_at timestamptz not null default now()
);

create table if not exists privacy_alerts (
  id text primary key,
  type text not null,
  severity text not null,
  actor_id text,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists blocked_ips (
  id text primary key,
  ip text not null,
  reason text not null default '',
  active boolean not null default true,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists pickup_reservations (
  id text primary key,
  order_id text references orders(id),
  user_id text references users(id),
  branch_id text,
  status text not null default 'Reservada',
  pickup_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists whatsapp_orders (
  id text primary key,
  order_id text references orders(id),
  phone text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'Creado',
  created_at timestamptz not null default now()
);

create table if not exists print_jobs (
  id text primary key,
  order_id text references orders(id),
  type text not null,
  format text not null,
  requested_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists merma_reports (
  id text primary key,
  batch_id text,
  product_id text references products(id),
  quantity numeric(10, 2) not null default 0,
  reason text not null,
  created_by text references users(id),
  created_at timestamptz not null default now()
);
