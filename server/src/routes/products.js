import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { all, one, run } from '../db.js'
import { authenticate } from '../auth.js'
import { config } from '../config.js'
import { HttpError, optionalString, requireInt, requireString, route } from '../http.js'
import { productToApi } from '../serializers.js'

export const productsRouter = Router()

export function loadOwnedStore(req) {
  const store = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
  if (!store) throw new HttpError(404, 'Магазин не найден')
  return store
}

export function assertStoreOwner(storeId, userId) {
  const store = one('select * from stores where id = ?', storeId)
  if (!store) throw new HttpError(404, 'Магазин не найден')
  if (store.user_id !== userId) throw new HttpError(403, 'Нет доступа к этому магазину')
  return store
}

function isProActive(store) {
  if (store.plan !== 'pro') return false
  if (store.subscription_status === 'inactive' || store.subscription_status === 'past_due') return false
  if (!store.subscription_expires_at) return true
  return new Date(store.subscription_expires_at).getTime() > Date.now()
}

function productLimit(store) {
  return isProActive(store) ? config.proProductLimit : config.freeProductLimit
}

function normalizePhotos(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new HttpError(400, 'Поле «photos» должно быть массивом')

  const photos = value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, 3)

  for (const photo of photos) {
    if (photo.length > 500_000) {
      throw new HttpError(400, 'Слишком большое изображение')
    }
  }

  return photos
}

function normalizeTags(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new HttpError(400, 'Поле «tags» должно быть массивом')

  const seen = new Set()
  const tags = []

  for (const item of value) {
    if (typeof item !== 'string') continue
    const name = item.replace(/\s+/g, ' ').trim().slice(0, 32)
    if (!name) continue
    const key = name.toLocaleLowerCase('ru-RU')
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(name)
  }

  return tags
}

function productWriteFromBody(body, storeId) {
  const name = requireString(body.name, { name: 'name', max: 120 })
  const description = optionalString(body.description, { name: 'description', max: 4000 })
  const price = requireInt(body.price, { name: 'price', min: 0, max: 100_000_000 })

  const rawSalePrice = body.salePrice === undefined || body.salePrice === null ? null : Number(body.salePrice)
  const salePrice =
    rawSalePrice !== null && Number.isInteger(rawSalePrice) && rawSalePrice > 0 && rawSalePrice < price
      ? rawSalePrice
      : null

  const discount = salePrice ? Math.round((1 - salePrice / price) * 100) : 0
  const photos = normalizePhotos(body.photos ?? (body.photo ? [body.photo] : []))
  const tags = normalizeTags(body.tags)

  return {
    store_id: storeId,
    name,
    description,
    price,
    sale_price: salePrice,
    discount,
    image_url: photos[0] ?? null,
    image_urls: JSON.stringify(photos),
    tags: JSON.stringify(tags),
  }
}

function assertStoreVisible(req, storeId) {
  const store = one('select * from stores where id = ?', storeId)
  if (!store) throw new HttpError(404, 'Магазин не найден')
  const visible = !store.hidden || store.user_id === req.user?.id || req.isAdmin
  if (!visible) throw new HttpError(404, 'Магазин не найден')
  return store
}

productsRouter.get(
  '/stores/:storeId/products',
  authenticate(false),
  route(async (req, res) => {
    const storeId = requireString(req.params.storeId, { name: 'storeId', max: 64 })
    assertStoreVisible(req, storeId)
    const limit = Math.min(Math.max(Number.parseInt(String(req.query?.limit ?? '24'), 10) || 24, 1), 60)
    const sort = ['newest', 'price-asc', 'price-desc'].includes(String(req.query?.sort))
      ? String(req.query?.sort)
      : 'newest'

    const priceSort = sort !== 'newest'
    const ascending = sort !== 'price-desc'
    const column = priceSort ? 'price' : 'created_at'

    const where = ['store_id = ?']
    const params = [storeId]

    const cursorValue = req.query?.cursorValue === undefined ? null : String(req.query.cursorValue)
    const cursorId = req.query?.cursorId === undefined ? null : String(req.query.cursorId)

    if (cursorValue !== null && cursorId) {
      const value = priceSort ? Number(cursorValue) : cursorValue
      where.push(
        ascending
          ? `(${column} > ? or (${column} = ? and id > ?))`
          : `(${column} < ? or (${column} = ? and id < ?))`,
      )
      params.push(value, value, cursorId)
    }

    const rows = all(
      `select * from products where ${where.join(' and ')} order by ${column} ${ascending ? 'asc' : 'desc'}, id ${ascending ? 'asc' : 'desc'} limit ?`,
      ...params,
      limit + 1,
    )

    const pageRows = rows.slice(0, limit)
    const lastRow = pageRows[pageRows.length - 1]

    res.json({
      products: pageRows.map(productToApi),
      hasMore: rows.length > limit,
      nextCursor: lastRow
        ? { value: priceSort ? lastRow.price : lastRow.created_at, id: lastRow.id }
        : null,
    })
  }),
)

productsRouter.get(
  '/stores/:storeId/products/popular',
  authenticate(false),
  route(async (req, res) => {
    const storeId = requireString(req.params.storeId, { name: 'storeId', max: 64 })
    assertStoreVisible(req, storeId)
    const limit = Math.min(Math.max(Number.parseInt(String(req.query?.limit ?? '3'), 10) || 3, 1), 12)

    const rows = all(
      'select * from products where store_id = ? order by views desc, id asc limit ?',
      storeId,
      limit,
    )

    res.json({ products: rows.map(productToApi) })
  }),
)

productsRouter.post(
  '/stores/:storeId/products',
  authenticate(true),
  route(async (req, res) => {
    const store = assertStoreOwner(req.params.storeId, req.user.id)
    const count = one('select count(*) as count from products where store_id = ?', store.id).count

    if (count >= productLimit(store)) {
      throw new HttpError(
        403,
        isProActive(store)
          ? 'Достигнут лимит товаров'
          : 'На бесплатном тарифе можно добавить не больше 10 товаров',
        'product_limit',
      )
    }

    const payload = productWriteFromBody(req.body ?? {}, store.id)
    const id = randomUUID()
    const now = new Date().toISOString()

    run(
      `insert into products (id, store_id, name, description, tags, image_url, image_urls, price, discount, sale_price, views, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      payload.store_id,
      payload.name,
      payload.description,
      payload.tags,
      payload.image_url,
      payload.image_urls,
      payload.price,
      payload.discount,
      payload.sale_price,
      now,
    )

    res.status(201).json({ product: productToApi(one('select * from products where id = ?', id)) })
  }),
)

productsRouter.put(
  '/products/:id',
  authenticate(true),
  route(async (req, res) => {
    const row = one('select * from products where id = ?', req.params.id)
    if (!row) throw new HttpError(404, 'Товар не найден')
    assertStoreOwner(row.store_id, req.user.id)

    const payload = productWriteFromBody(req.body ?? {}, row.store_id)

    run(
      `update products set name = ?, description = ?, tags = ?, image_url = ?, image_urls = ?, price = ?, discount = ?, sale_price = ?
       where id = ?`,
      payload.name,
      payload.description,
      payload.tags,
      payload.image_url,
      payload.image_urls,
      payload.price,
      payload.discount,
      payload.sale_price,
      row.id,
    )

    res.json({ product: productToApi(one('select * from products where id = ?', row.id)) })
  }),
)

productsRouter.delete(
  '/products/:id',
  authenticate(true),
  route(async (req, res) => {
    const row = one('select * from products where id = ?', req.params.id)
    if (!row) throw new HttpError(404, 'Товар не найден')
    assertStoreOwner(row.store_id, req.user.id)
    run('delete from products where id = ?', row.id)
    res.status(204).end()
  }),
)
