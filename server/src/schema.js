// SQLite schema for the alwib API. Timestamps are ISO-8601 UTC strings so they
// can be compared lexicographically in SQL.
export const SCHEMA = `
create table if not exists users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  email_confirmed_at text,
  provider text not null default 'email',
  created_at text not null,
  last_sign_in_at text
);

create table if not exists email_tokens (
  token text primary key,
  user_id text not null references users(id) on delete cascade,
  kind text not null check (kind in ('confirm', 'reset')),
  expires_at text not null,
  used_at text,
  created_at text not null
);

create index if not exists email_tokens_user_idx on email_tokens (user_id, kind);

create table if not exists admin_users (
  user_id text primary key references users(id) on delete cascade,
  created_at text not null
);

create table if not exists stores (
  id text primary key,
  user_id text references users(id) on delete set null,
  name text,
  slug text,
  description text,
  logo_url text,
  banner_url text,
  theme text,
  whatsapp text,
  telegram text,
  plan text not null default 'free',
  subscription_status text not null default 'inactive',
  subscription_started_at text,
  subscription_expires_at text,
  views integer not null default 0,
  hidden integer not null default 0,
  created_at text not null
);

create unique index if not exists stores_slug_key on stores (slug) where slug is not null and slug <> '';
create index if not exists stores_user_idx on stores (user_id);
create index if not exists stores_catalog_idx on stores (hidden, views desc, created_at desc);

create table if not exists products (
  id text primary key,
  store_id text not null references stores(id) on delete cascade,
  name text not null,
  description text,
  tags text not null default '[]',
  image_url text,
  image_urls text not null default '[]',
  price integer not null,
  discount integer not null default 0,
  sale_price integer,
  views integer not null default 0,
  created_at text not null
);

create index if not exists products_store_created_idx on products (store_id, created_at desc, id desc);
create index if not exists products_store_price_idx on products (store_id, price, id);

create table if not exists store_tags (
  id text primary key,
  store_id text not null references stores(id) on delete cascade,
  name text not null,
  normalized_name text not null,
  created_at text not null,
  unique (store_id, normalized_name)
);

create table if not exists store_subscriptions_private (
  store_id text primary key references stores(id) on delete cascade,
  payment_method_id text,
  last_payment_id text,
  last_payment_status text,
  last_payment_at text,
  failed_attempts integer not null default 0,
  last_failure_at text,
  cancellation_reason text,
  created_at text not null,
  updated_at text not null
);

create table if not exists subscription_payments (
  id integer primary key autoincrement,
  store_id text not null references stores(id) on delete cascade,
  yookassa_payment_id text not null unique,
  payment_type text not null,
  status text not null,
  amount real not null,
  currency text not null default 'RUB',
  paid integer not null default 0,
  plan text,
  billing_interval text,
  period_start text,
  period_end text,
  paid_at text,
  processed_at text,
  payment_method_id text,
  failure_reason text,
  metadata text,
  payload text,
  created_at text not null,
  updated_at text not null
);

create table if not exists user_activity (
  user_id text primary key references users(id) on delete cascade,
  last_seen_at text not null
);

create table if not exists activity_events (
  id integer primary key autoincrement,
  user_id text references users(id) on delete cascade,
  created_at text not null
);

create index if not exists activity_events_created_idx on activity_events (created_at);

create table if not exists page_views (
  id integer primary key autoincrement,
  entity text not null check (entity in ('store', 'product')),
  entity_id text not null,
  created_at text not null
);

create index if not exists page_views_created_idx on page_views (created_at);
create index if not exists page_views_entity_idx on page_views (entity, entity_id);
`
