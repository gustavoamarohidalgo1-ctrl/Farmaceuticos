alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check
  check (role in ('client', 'admin', 'delivery', 'pharmacist', 'cashier', 'warehouse', 'supervisor'));

alter table audit_log add column if not exists request_id text;
alter table audit_log add column if not exists ip text;
alter table audit_log add column if not exists user_agent text;
alter table audit_log add column if not exists severity text not null default 'info';

create table if not exists inventory_movements (
  id text primary key,
  product_id text not null references products(id),
  branch_id text references branches(id),
  batch_id text references batches(id),
  type text not null,
  quantity integer not null,
  reason text not null,
  reference_type text,
  reference_id text,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists branch_transfers (
  id text primary key,
  product_id text not null references products(id),
  from_branch_id text not null references branches(id),
  to_branch_id text not null references branches(id),
  quantity integer not null check (quantity > 0),
  status text not null default 'Solicitada',
  created_by text references users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists invoice_sequences (
  type text primary key,
  series text not null,
  next_number integer not null default 1
);

insert into invoice_sequences (type, series, next_number)
values ('boleta', 'B001', 1), ('factura', 'F001', 1)
on conflict (type) do nothing;

create table if not exists notification_templates (
  id text primary key,
  event text not null unique,
  title text not null,
  body text not null,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into notification_templates (id, event, title, body)
values
  ('tpl-order-status', 'order_status', 'Pedido actualizado', 'Tu pedido {{orderId}} esta {{status}}.'),
  ('tpl-payment', 'payment', 'Pago actualizado', 'Pedido {{orderId}}: pago {{status}}.'),
  ('tpl-prescription', 'prescription', 'Receta actualizada', 'Pedido {{orderId}}: receta {{status}}.'),
  ('tpl-delivery', 'delivery', 'Delivery actualizado', 'Tu pedido {{orderId}} esta {{status}}.')
on conflict (event) do nothing;

create index if not exists idx_inventory_movements_product on inventory_movements(product_id);
create index if not exists idx_inventory_movements_branch on inventory_movements(branch_id);
create index if not exists idx_audit_log_action on audit_log(action);
create index if not exists idx_audit_log_created_at on audit_log(created_at);
