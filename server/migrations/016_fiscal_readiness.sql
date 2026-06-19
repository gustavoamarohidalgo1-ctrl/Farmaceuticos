create table if not exists companies (
  id text primary key,
  legal_name text not null,
  ruc text not null,
  fiscal_address text not null default '',
  active boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table companies add column if not exists created_at timestamptz not null default now();
alter table companies add column if not exists updated_at timestamptz not null default now();
alter table companies add column if not exists settings jsonb not null default '{}'::jsonb;
alter table companies add column if not exists active boolean not null default true;
alter table companies add column if not exists fiscal_address text not null default '';

create unique index if not exists idx_companies_ruc on companies(ruc);

create table if not exists tax_config (
  id text primary key default 'default',
  exempt_product_ids jsonb not null default '[]'::jsonb,
  igv_percent numeric not null default 18,
  rounding text not null default '2_decimals',
  tax_included boolean not null default true,
  updated_by text references users(id),
  updated_at timestamptz not null default now()
);

insert into tax_config (id) values ('default')
on conflict (id) do nothing;
