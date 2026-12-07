#!/usr/bin/env node
// Imports a JSON export of the old Supabase database into the SQLite store.
//
//   node src/scripts/migrate-from-supabase.js --input data/supabase-export.json
//
// The JSON file is produced by scripts/export-from-supabase.sh and contains
// arrays: users, stores, products, store_tags, store_subscriptions_private,
// subscription_payments. Storage files must already be copied to UPLOADS_DIR
// (the export script does that), and URLs are rewritten to /uploads/...
import { readFileSync } from 'node:fs'
import { db, run, transaction } from '../db.js'

const args = process.argv.slice(2)
const inputIndex = args.indexOf('--input')
const inputPath = inputIndex >= 0 ? args[inputIndex + 1] : 'data/supabase-export.json'

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://supabase.alwib.ru'
const STORAGE_PREFIX = `${SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/public/Alwib-store/`

const data = JSON.parse(readFileSync(inputPath, 'utf8'))

const iso = (value) => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const jsonArray = (value) => {
  if (Array.isArray(value)) return JSON.stringify(value)
  if (typeof value === 'string' && value.startsWith('{')) {
    // Postgres array literal, e.g. {a,b}
    const inner = value.slice(1, -1)
    if (!inner) return '[]'
    return JSON.stringify(
      inner.split(',').map((item) => item.replace(/^"|"$/g, '').replace(/\\"/g, '"')),
    )
  }
  return '[]'
}

const rewriteUrl = (value) => {
  if (typeof value !== 'string') return value
  if (value.startsWith(STORAGE_PREFIX)) return `/uploads/${value.slice(STORAGE_PREFIX.length)}`
  return value
}

const rewriteUrlArray = (value) => {
  const items = Array.isArray(value) ? value : JSON.parse(jsonArray(value))
  return JSON.stringify(items.map(rewriteUrl))
}

const counts = {}

transaction(() => {
  for (const user of data.users ?? []) {
    run(
      `insert or replace into users (id, email, password_hash, email_confirmed_at, provider, created_at, last_sign_in_at)
       values (?, ?, ?, ?, ?, ?, ?)`,
      user.id,
      String(user.email).toLowerCase(),
      user.encrypted_password,
      iso(user.email_confirmed_at),
      'email',
      iso(user.created_at),
      iso(user.last_sign_in_at),
    )
    counts.users = (counts.users ?? 0) + 1
  }

  for (const store of data.stores ?? []) {
    run(
      `insert or replace into stores
         (id, user_id, name, slug, description, logo_url, banner_url, theme, whatsapp, telegram,
          plan, subscription_status, subscription_started_at, subscription_expires_at,
          views, hidden, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      store.id,
      store.user_id,
      store.name,
      store.slug,
      store.description,
      rewriteUrl(store.logo_url),
      rewriteUrl(store.banner_url),
      store.theme,
      store.whatsapp,
      store.telegram,
      store.plan ?? 'free',
      store.subscription_status ?? 'inactive',
      iso(store.subscription_started_at),
      iso(store.subscription_expires_at),
      store.views ?? 0,
      store.hidden ? 1 : 0,
      iso(store.created_at),
    )
    counts.stores = (counts.stores ?? 0) + 1
  }

  for (const product of data.products ?? []) {
    run(
      `insert or replace into products
         (id, store_id, name, description, tags, image_url, image_urls, price, discount, sale_price, views, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      product.id,
      product.store_id,
      product.name,
      product.description,
      jsonArray(product.tags),
      rewriteUrl(product.image_url),
      rewriteUrlArray(product.image_urls),
      product.price ?? 0,
      product.discount ?? 0,
      product.sale_price,
      product.views ?? 0,
      iso(product.created_at),
    )
    counts.products = (counts.products ?? 0) + 1
  }

  for (const tag of data.store_tags ?? []) {
    run(
      `insert or replace into store_tags (id, store_id, name, normalized_name, created_at)
       values (?, ?, ?, ?, ?)`,
      tag.id,
      tag.store_id,
      tag.name,
      tag.normalized_name,
      iso(tag.created_at),
    )
    counts.tags = (counts.tags ?? 0) + 1
  }

  for (const row of data.store_subscriptions_private ?? []) {
    run(
      `insert or replace into store_subscriptions_private
         (store_id, payment_method_id, last_payment_id, last_payment_status, last_payment_at,
          failed_attempts, last_failure_at, cancellation_reason, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.store_id,
      row.payment_method_id,
      row.last_payment_id,
      row.last_payment_status,
      iso(row.last_payment_at),
      row.failed_attempts ?? 0,
      iso(row.last_failure_at),
      row.cancellation_reason,
      iso(row.created_at),
      iso(row.updated_at),
    )
    counts.subscriptions = (counts.subscriptions ?? 0) + 1
  }

  for (const row of data.subscription_payments ?? []) {
    run(
      `insert or replace into subscription_payments
         (store_id, yookassa_payment_id, payment_type, status, amount, currency, paid, plan,
          billing_interval, period_start, period_end, paid_at, processed_at, payment_method_id,
          failure_reason, metadata, payload, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.store_id,
      row.yookassa_payment_id,
      row.payment_type,
      row.status,
      Number(row.amount ?? 0),
      row.currency ?? 'RUB',
      row.paid ? 1 : 0,
      row.plan,
      row.billing_interval,
      iso(row.period_start),
      iso(row.period_end),
      iso(row.paid_at),
      iso(row.processed_at),
      row.payment_method_id,
      row.failure_reason,
      row.metadata ? JSON.stringify(row.metadata) : null,
      row.payload ? JSON.stringify(row.payload) : null,
      iso(row.created_at),
      iso(row.updated_at),
    )
    counts.payments = (counts.payments ?? 0) + 1
  }
})

console.log('[migrate] imported', counts)
console.log('[migrate] stores:', db.prepare('select count(*) as c from stores').get().c)
console.log('[migrate] products:', db.prepare('select count(*) as c from products').get().c)
console.log('[migrate] users:', db.prepare('select count(*) as c from users').get().c)
