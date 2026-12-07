import express from 'express'
import { mkdirSync } from 'node:fs'
import { config } from './config.js'
import { syncAdminUsers } from './auth.js'
import { authRouter } from './routes/auth.js'
import { storesRouter } from './routes/stores.js'
import { productsRouter } from './routes/products.js'
import { tagsRouter } from './routes/tags.js'
import { miscRouter } from './routes/misc.js'
import { adminRouter } from './routes/admin.js'
import { billingRouter, processRenewals } from './routes/billing.js'

mkdirSync(config.uploadsDir, { recursive: true })
syncAdminUsers()

export const app = express()

app.set('trust proxy', 1)
app.disable('x-powered-by')

app.use(express.json({ limit: '2mb' }))

app.use((req, res, next) => {
  const origin = req.headers.origin
  const allowed = new Set([config.siteUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'])

  if (origin && allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Credentials', 'true')
  }
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Internal-Token')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')

  if (req.method === 'OPTIONS') return res.status(204).end()
  next()
})

app.use('/uploads', express.static(config.uploadsDir, { maxAge: '30d', immutable: true, index: false }))

app.use('/api/auth', authRouter)
app.use('/api/stores', storesRouter)
app.use('/api', productsRouter)
app.use('/api', tagsRouter)
app.use('/api', miscRouter)
app.use('/api/admin', adminRouter)
app.use('/api', billingRouter)

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'not_found', message: 'Метод не найден' })
})

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((error, _req, res, _next) => {
  const status = error?.status && Number.isInteger(error.status) ? error.status : 500

  if (status >= 500) {
    console.error('[api] unhandled error', error)
  }

  if (error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'file_too_large', message: 'Файл больше 8 МБ' })
  }

  const message =
    status >= 500 ? 'Внутренняя ошибка сервера' : error?.message || 'Ошибка запроса'

  res.status(status).json({ error: error?.code ?? (status >= 500 ? 'internal_error' : 'bad_request'), message })
})

const server = app.listen(config.port, '127.0.0.1', () => {
  console.log(`[api] listening on 127.0.0.1:${config.port} (db: ${config.dbPath})`)
})

async function runRenewals() {
  try {
    const result = await processRenewals()
    if (result.processed > 0) {
      console.log('[billing] renewals', result)
    }
  } catch (error) {
    console.error('[billing] renewals failed', error)
  }
}

const renewalTimer = setInterval(runRenewals, config.renewalIntervalMs)
renewalTimer.unref()
setTimeout(runRenewals, 30_000).unref()

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`[api] ${signal}, shutting down`)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 5_000).unref()
  })
}
