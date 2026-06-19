alter table products add column if not exists active_ingredient text not null default '';
alter table products add column if not exists laboratory text not null default '';
alter table products add column if not exists min_stock integer not null default 5;
alter table products add column if not exists supplier_id text;

alter table coupons add column if not exists max_uses integer;
alter table coupons add column if not exists max_uses_per_user integer;
alter table coupons add column if not exists usage_count integer not null default 0;
alter table coupons add column if not exists used_by jsonb not null default '{}'::jsonb;

alter table promotions add column if not exists type text not null default 'category_percent';
alter table promotions add column if not exists product_ids jsonb not null default '[]'::jsonb;
alter table promotions add column if not exists laboratory text;
alter table promotions add column if not exists branch_ids jsonb not null default '[]'::jsonb;
alter table promotions add column if not exists buy_quantity integer not null default 1;
alter table promotions add column if not exists get_quantity integer not null default 1;
alter table promotions add column if not exists percent numeric(5, 2) not null default 0;
alter table promotions add column if not exists discount_type text not null default 'fixed';
alter table promotions add column if not exists discount_value numeric(10, 2) not null default 0;
alter table promotions add column if not exists start_at timestamptz;
alter table promotions add column if not exists end_at timestamptz;
alter table promotions add column if not exists hours jsonb;
alter table promotions add column if not exists days_of_week jsonb not null default '[]'::jsonb;

create table if not exists returns (
  id text primary key,
  order_id text not null references orders(id),
  user_id text,
  reason text not null,
  items jsonb not null default '[]'::jsonb,
  total numeric(10, 2) not null default 0,
  status text not null,
  processed_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists credit_notes (
  id text primary key,
  return_id text references returns(id),
  order_id text references orders(id),
  total numeric(10, 2) not null default 0,
  status text not null,
  created_at timestamptz not null default now()
);

create table if not exists customer_profiles (
  id text primary key,
  user_id text not null references users(id),
  frequent_addresses jsonb not null default '[]'::jsonb,
  medical_notes text not null default '',
  internal_notes text not null default '',
  tags jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table if not exists automation_alerts (
  id text primary key,
  type text not null,
  severity text not null,
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
