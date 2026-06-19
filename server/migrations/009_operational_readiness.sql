do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'users_role_check'
  ) then
    alter table users drop constraint users_role_check;
  end if;
end $$;

alter table users add constraint users_role_check
  check (role in ('client', 'admin', 'delivery', 'pharmacist', 'cashier', 'warehouse', 'supervisor', 'auditor'));

create table if not exists idempotency_keys (
  key text not null,
  scope text not null,
  actor_id text not null,
  request_hash text not null,
  status_code integer not null default 200,
  response_body jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (key, scope, actor_id)
);

create index if not exists idx_idempotency_keys_created_at on idempotency_keys(created_at);
create index if not exists idx_orders_user_created on orders(user_id, created_at desc);
create index if not exists idx_orders_status_created on orders(status, created_at desc);
create index if not exists idx_orders_payment_status_created on orders(payment_status, created_at desc);
create index if not exists idx_orders_branch_created on orders(branch_id, created_at desc);
create index if not exists idx_orders_delivery_user_status on orders(delivery_user_id, status);
create index if not exists idx_orders_source_created on orders(source, created_at desc);
create index if not exists idx_products_barcode on products(barcode);
create index if not exists idx_products_category on products(category);
create index if not exists idx_products_flags on products(featured, offer, best_seller);
create index if not exists idx_branch_inventory_product_branch on branch_inventory(product_id, branch_id);
create index if not exists idx_audit_log_action_created on audit_log(action, created_at desc);
create index if not exists idx_audit_log_actor_created on audit_log(actor_id, created_at desc);
create index if not exists idx_uploads_user_type_created on uploads(user_id, type, created_at desc);
