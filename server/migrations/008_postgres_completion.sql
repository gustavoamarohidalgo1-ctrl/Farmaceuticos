alter table purchase_orders add column if not exists received_items jsonb not null default '[]'::jsonb;
alter table purchase_orders add column if not exists updated_at timestamptz;

create index if not exists idx_purchase_orders_status on purchase_orders(status);
create index if not exists idx_delivery_tracking_order on delivery_tracking(order_id);

create table if not exists rate_limit_buckets (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

create index if not exists idx_rate_limit_buckets_reset_at on rate_limit_buckets(reset_at);
