import { jsonParse } from './db.js'

export function storeToApi(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name ?? '',
    domain: row.slug ?? '',
    description: row.description ?? '',
    photo: row.logo_url ?? null,
    banner: row.banner_url ?? null,
    theme: row.theme ?? 'minimal',
    whatsapp: row.whatsapp ?? null,
    telegram: row.telegram ?? null,
    plan: row.plan ?? 'free',
    subscriptionStatus: row.subscription_status ?? 'inactive',
    subscriptionExpiresAt: row.subscription_expires_at ?? null,
    views: row.views ?? 0,
    hidden: Boolean(row.hidden),
  }
}

export function catalogItemToApi(row) {
  return {
    id: row.id,
    name: (row.name ?? '').trim() || 'Магазин',
    slug: row.slug ?? '',
    description: (row.description ?? '').trim() || 'Описание магазина пока не добавлено.',
    logoUrl: row.logo_url ?? null,
    views: row.views ?? 0,
  }
}

export function productToApi(row) {
  const photos = (jsonParse(row.image_urls, []) ?? []).filter(Boolean).slice(0, 3)
  if (!photos.length && row.image_url) photos.push(row.image_url)

  const salePrice =
    row.sale_price && row.sale_price > 0 && row.sale_price < row.price
      ? row.sale_price
      : row.discount > 0
        ? Math.round(row.price * (1 - row.discount / 100))
        : null

  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    price: row.price,
    salePrice,
    tags: jsonParse(row.tags, []),
    photos,
    photo: photos[0] ?? null,
    views: row.views ?? 0,
  }
}

export function tagToApi(row) {
  return {
    id: row.id,
    storeId: row.store_id,
    name: row.name,
    createdAt: row.created_at,
  }
}

export function adminStoreToApi(row) {
  return {
    id: row.id,
    name: row.name ?? null,
    slug: row.slug ?? null,
    views: row.views ?? 0,
    plan: row.plan ?? 'free',
    hidden: Boolean(row.hidden),
    createdAt: row.created_at,
    ownerId: row.user_id ?? null,
    ownerEmail: row.owner_email ?? null,
    productsCount: row.products_count ?? 0,
    subscriptionStatus: row.subscription_status ?? 'inactive',
    subscriptionExpiresAt: row.subscription_expires_at ?? null,
  }
}

export function adminUserToApi(row) {
  return {
    id: row.id,
    email: row.email,
    createdAt: row.created_at,
    lastSignInAt: row.last_sign_in_at ?? null,
    lastSeenAt: row.last_seen_at ?? null,
    storesCount: row.stores_count ?? 0,
    lastActivityAt: row.last_seen_at ?? row.last_sign_in_at ?? null,
    emailConfirmed: Boolean(row.email_confirmed_at),
  }
}
