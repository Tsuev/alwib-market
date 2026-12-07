import { join } from 'node:path'

function env(name, fallback = '') {
  const value = process.env[name]
  return value === undefined ? fallback : value.trim()
}

function envInt(name, fallback) {
  const parsed = Number.parseInt(env(name, ''), 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const config = {
  port: envInt('PORT', 4000),
  dbPath: env('DB_PATH') || join(process.cwd(), 'data', 'alwib.db'),
  uploadsDir: env('UPLOADS_DIR') || join(process.cwd(), 'data', 'uploads'),
  siteUrl: env('SITE_URL', 'https://store.alwib.ru').replace(/\/+$/, ''),
  jwtSecret: env('JWT_SECRET'),
  jwtExpiresIn: env('JWT_EXPIRES_IN', '30d'),
  adminEmails: env('ADMIN_EMAILS', 'tsuevjudoka@gmail.com')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
  internalToken: env('INTERNAL_TOKEN'),

  smtpHost: env('SMTP_HOST'),
  smtpPort: envInt('SMTP_PORT', 587),
  smtpSecure: env('SMTP_SECURE', 'false') === 'true',
  smtpUser: env('SMTP_USER'),
  smtpPass: env('SMTP_PASS'),
  mailFrom: env('MAIL_FROM', 'Alwib <no-reply@alwib.ru>'),

  yookassaEnv: env('YOOKASSA_ENV', 'prod').toLowerCase(),
  yookassaTestShopId: env('YOOKASSA_TEST_SHOP_ID'),
  yookassaTestSecret: env('YOOKASSA_TEST_SECRET_KEY'),
  yookassaProdShopId: env('YOOKASSA_PROD_SHOP_ID'),
  yookassaProdSecret: env('YOOKASSA_PROD_SECRET_KEY'),
  yookassaProPrice: env('YOOKASSA_PRO_PRICE', '690.00'),
  yookassaReturnUrl: env('YOOKASSA_RETURN_URL', `${env('SITE_URL', 'https://store.alwib.ru')}/?subscription=success`),
  yookassaWebhookUrl: env('YOOKASSA_WEBHOOK_URL', 'https://store.alwib.ru/api/webhooks/yookassa'),

  proProductLimit: envInt('PRO_PRODUCT_LIMIT', 1000),
  freeProductLimit: envInt('FREE_PRODUCT_LIMIT', 10),
  renewalIntervalMs: envInt('RENEWAL_INTERVAL_MS', 6 * 60 * 60 * 1000),
}

if (!config.jwtSecret) {
  throw new Error('JWT_SECRET is required')
}
