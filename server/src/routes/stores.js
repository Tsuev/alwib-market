import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { all, nowIso, one, run } from '../db.js'
import { authenticate, syncAdminUsers } from '../auth.js'
import { HttpError, optionalString, requireString, route } from '../http.js'
import { catalogItemToApi, storeToApi } from '../serializers.js'

export const storesRouter = Router()

const RESERVED_SLUGS = new Set([
  'test', 'admin', 'store', 'shop', 'market', 'alwib',
  'api', 'auth', 'login', 'logout', 'signup', 'dashboard',
  'settings', 'account', 'profile', 'help', 'support',
  'stores', 'documents', 'preview',
  'www', 'mail', 'ftp', 'static', 'assets', 'cdn', 'preview',
])

const SLUG_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]{1}$/

const CATALOG_LIMIT = 24
const MAX_CATALOG_LIMIT = 48

function normalizeSlug(value) {
  const slug = String(value ?? '').trim().toLowerCase()
  if (!slug) return null
  return slug
}

function assertSlug(slug) {
  if (!SLUG_RE.test(slug)) {
    throw new HttpError(400, 'Домен может содержать строчные латинские буквы, цифры и дефис', 'invalid_slug')
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new HttpError(400, 'Этот домен зарезервирован', 'reserved_slug')
  }
}

function slugTaken(slug, excludeStoreId, excludeUserId) {
  if (excludeStoreId) {
    return Boolean(one("select 1 as ok from stores where slug = ? and id <> ?", slug, excludeStoreId))
  }
  if (excludeUserId) {
    return Boolean(one("select 1 as ok from stores where slug = ? and coalesce(user_id, '') <> ?", slug, excludeUserId))
  }
  return Boolean(one('select 1 as ok from stores where slug = ?', slug))
}

storesRouter.get(
  '/check-slug',
  authenticate(false),
  route(async (req, res) => {
    const slug = normalizeSlug(req.query?.slug)

    if (!slug) return res.json({ available: false, reason: 'invalid' })
    if (!SLUG_RE.test(slug)) return res.json({ available: false, reason: 'invalid' })
    if (RESERVED_SLUGS.has(slug)) return res.json({ available: false, reason: 'reserved' })

    const available = !slugTaken(slug, null, req.user?.id ?? null)
    res.json({ available, reason: available ? undefined : 'taken' })
  }),
)

storesRouter.get(
  '/catalog',
  route(async (req, res) => {
    const search = optionalString(req.query?.search, { name: 'search', max: 100 }) ?? ''
    const sort = req.query?.sort === 'views-asc' ? 'views-asc' : 'views-desc'
    const offset = Math.max(0, Number.parseInt(String(req.query?.offset ?? '0'), 10) || 0)
    const limitRaw = Number.parseInt(String(req.query?.limit ?? CATALOG_LIMIT), 10) || CATALOG_LIMIT
    const limit = Math.min(Math.max(limitRaw, 1), MAX_CATALOG_LIMIT)

    const term = search.replace(/[%_]/g, ' ').trim()
    const where = ["hidden = 0", "slug is not null", "slug <> ''"]
    const params = []

    if (term) {
      where.push('(name like ? or description like ?)')
      params.push(`%${term}%`, `%${term}%`)
    }

    const order = sort === 'views-asc' ? 'views asc, created_at desc' : 'views desc, created_at desc'

    const rows = all(
      `select id, name, slug, description, logo_url, views
         from stores
        where ${where.join(' and ')}
        order by ${order}
        limit ? offset ?`,
      ...params,
      limit + 1,
      offset,
    )

    res.json({
      stores: rows.slice(0, limit).map(catalogItemToApi),
      hasMore: rows.length > limit,
    })
  }),
)

storesRouter.get(
  '/me',
  authenticate(true),
  route(async (req, res) => {
    const row = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
    res.json({ store: storeToApi(row) })
  }),
)

storesRouter.put(
  '/me',
  authenticate(true),
  route(async (req, res) => {
    const body = req.body ?? {}
    const existing = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)

    const name = optionalString(body.name, { name: 'name', max: 60 })
    const description = optionalString(body.description, { name: 'description', max: 4000 })
    const logo = optionalString(body.photo, { name: 'photo', max: 2000 })
    const banner = optionalString(body.banner, { name: 'banner', max: 2000 })
    const theme = optionalString(body.theme, { name: 'theme', max: 40 })
    const whatsapp = optionalString(body.whatsapp, { name: 'whatsapp', max: 120 })
    const telegram = optionalString(body.telegram, { name: 'telegram', max: 120 })
    const slug = normalizeSlug(body.domain)

    if (slug) {
      assertSlug(slug)
      if (slugTaken(slug, existing?.id ?? null, req.user.id)) {
        throw new HttpError(409, 'Этот домен уже занят', 'slug_taken')
      }
    }

    const now = nowIso()

    if (existing) {
      run(
        `update stores set
           name = ?, slug = ?, description = ?, logo_url = ?, banner_url = ?,
           theme = ?, whatsapp = ?, telegram = ?
         where id = ?`,
        name,
        slug,
        description,
        logo,
        banner,
        theme,
        whatsapp,
        telegram,
        existing.id,
      )
    } else {
      run(
        `insert into stores (id, user_id, name, slug, description, logo_url, banner_url, theme, whatsapp, telegram, plan, subscription_status, views, hidden, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'free', 'inactive', 0, 0, ?)`,
        randomUUID(),
        req.user.id,
        name,
        slug,
        description,
        logo,
        banner,
        theme ?? 'minimal',
        whatsapp,
        telegram,
        now,
      )
    }

    syncAdminUsers()

    const saved = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
    res.json({ store: storeToApi(saved) })
  }),
)

storesRouter.patch(
  '/me/theme',
  authenticate(true),
  route(async (req, res) => {
    const theme = requireString(req.body?.theme, { name: 'theme', max: 40 })
    const existing = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
    if (!existing) throw new HttpError(404, 'Магазин не найден')

    run('update stores set theme = ? where id = ?', theme, existing.id)
    res.json({ store: storeToApi(one('select * from stores where id = ?', existing.id)) })
  }),
)

storesRouter.post(
  '/me/free-fallbacks',
  authenticate(true),
  route(async (req, res) => {
    const existing = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
    if (!existing) throw new HttpError(404, 'Магазин не найден')

    run(
      "update stores set plan = 'free', theme = 'minimal', subscription_status = 'inactive' where id = ?",
      existing.id,
    )

    res.json({ store: storeToApi(one('select * from stores where id = ?', existing.id)) })
  }),
)

storesRouter.get(
  '/:slug',
  authenticate(false),
  route(async (req, res) => {
    const slug = normalizeSlug(req.params.slug)
    if (!slug) throw new HttpError(404, 'Магазин не найден')

    const row = one("select * from stores where slug = ?", slug)
    if (!row) throw new HttpError(404, 'Магазин не найден')

    const visible = !row.hidden || row.user_id === req.user?.id || req.isAdmin
    if (!visible) throw new HttpError(404, 'Магазин не найден')

    res.json({ store: storeToApi(row) })
  }),
)

export { RESERVED_SLUGS, SLUG_RE }
