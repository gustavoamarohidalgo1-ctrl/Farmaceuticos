create table if not exists risk_sla_policies (
  risk_type text primary key,
  hours integer not null check (hours > 0),
  severity text not null default 'warning',
  updated_by text references users(id),
  updated_at timestamptz not null default now()
);

insert into risk_sla_policies (risk_type, hours, severity)
values
  ('acceso_sensible', 4, 'critical'),
  ('pago_fallido', 8, 'warning'),
  ('pedido_demorado', 12, 'warning'),
  ('receta_pendiente', 12, 'warning'),
  ('producto_por_vencer', 72, 'warning'),
  ('stock_critico', 24, 'warning')
on conflict (risk_type) do nothing;
