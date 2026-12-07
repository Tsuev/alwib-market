import { Router } from 'express'
import { mkdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import multer from 'multer'
import { config } from '../config.js'
import { one, run } from '../db.js'
import { authenticate } from '../auth.js'
import { HttpError, optionalString, route } from '../http.js'

export const miscRouter = Router()

const VIEWABLE_ENTITIES = new Set(['store', 'product'])

miscRouter.post(
  '/views',
  route(async (req, res) => {
    const entity = String(req.body?.entity ?? '')
    const id = optionalString(req.body?.id, { name: 'id', max: 64 })

    if (!VIEWABLE_ENTITIES.has(entity) || !id) {
      throw new HttpError(400, 'Некорректный запрос')
    }

    const table = entity === 'store' ? 'stores' : 'products'
    const row = one(`select id, views from ${table} where id = ?`, id)
    if (!row) throw new HttpError(404, 'Не найдено')

    run(`update ${table} set views = coalesce(views, 0) + 1 where id = ?`, id)
    run(
      'insert into page_views (entity, entity_id, created_at) values (?, ?, ?)',
      entity,
      id,
      new Date().toISOString(),
    )

    res.json({ ok: true, views: (row.views ?? 0) + 1 })
  }),
)

const ACTIVITY_EVENT_GAP_MS = 15 * 60 * 1000

miscRouter.post(
  '/activity/ping',
  authenticate(true),
  route(async (req, res) => {
    const now = new Date()
    const iso = now.toISOString()
    const previous = one('select last_seen_at from user_activity where user_id = ?', req.user.id)

    run(
      `insert into user_activity (user_id, last_seen_at) values (?, ?)
       on conflict (user_id) do update set last_seen_at = excluded.last_seen_at`,
      req.user.id,
      iso,
    )

    if (!previous || now.getTime() - new Date(previous.last_seen_at).getTime() > ACTIVITY_EVENT_GAP_MS) {
      run('insert into activity_events (user_id, created_at) values (?, ?)', req.user.id, iso)
    }

    res.status(204).end()
  }),
)

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
const PREFIXES = new Set(['store', 'product', 'banner'])

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const dir = join(config.uploadsDir, req.user.id)
    mkdirSync(dir, { recursive: true })
    cb(null, dir)
  },
  filename(req, file, cb) {
    const rawPrefix = String(req.body?.prefix ?? req.query?.prefix ?? 'store')
    const prefix = PREFIXES.has(rawPrefix) ? rawPrefix : 'store'
    const extension = extname(file.originalname || '').toLowerCase().slice(0, 6) || '.jpg'
    cb(null, `${prefix}-${Date.now()}${extension}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new HttpError(400, 'Допустимы только изображения (JPG, PNG, WebP, GIF)'))
      return
    }
    cb(null, true)
  },
})

miscRouter.post(
  '/uploads',
  authenticate(true),
  upload.single('file'),
  route(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Файл не получен')

    res.status(201).json({
      url: `/uploads/${req.user.id}/${req.file.filename}`,
      size: req.file.size,
    })
  }),
)

miscRouter.get('/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})
