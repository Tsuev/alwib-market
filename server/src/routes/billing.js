import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { config } from '../config.js'
import { nowIso, one, all, run, transaction } from '../db.js'
import { authenticate } from '../auth.js'
import { HttpError, route } from '../http.js'

export const billingRouter = Router()

function resolveCredentials() {
  if (config.yookassaEnv === 'test') {
    return {
      shopId: config.yookassaTestShopId,
      secretKey: config.yookassaTestSecret,
      mode: 'test',
    }
  }

  return {
    shopId: config.yookassaProdShopId,
    secretKey: config.yookassaProdSecret,
    mode: 'prod',
  }
}

function assertCredentials(credentials) {
  if (!credentials.shopId || !credentials.secretKey) {
    throw new HttpError(500, 'Платёжные реквизиты не настроены', 'missing_env')
  }
}

function basicAuth(credentials) {
  return Buffer.from(`${credentials.shopId}:${credentials.secretKey}`).toString('base64')
}

function addMonths(iso, months) {
  const date = new Date(iso)
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString()
}

export function isSubscriptionActive(store) {
  if (!store || store.plan !== 'pro') return false
  if (store.subscription_status === 'inactive' || store.subscription_status === 'past_due') return false
  if (!store.subscription_expires_at) return true
  return new Date(store.subscription_expires_at).getTime() > Date.now()
}

async function yookassaRequest(path, { method = 'GET', body, idempotenceKey } = {}) {
  const credentials = resolveCredentials()
  assertCredentials(credentials)

  const headers = {
    Authorization: `Basic ${basicAuth(credentials)}`,
    'Content-Type': 'application/json',
  }
  if (idempotenceKey) headers['Idempotence-Key'] = idempotenceKey

  const response = await fetch(`https://api.yookassa.ru/v3${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })

  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  return { ok: response.ok, status: response.status, json, text }
}

billingRouter.get(
  '/subscription',
  authenticate(true),
  route(async (req, res) => {
    const store = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
    if (!store) throw new HttpError(404, 'Магазин не найден')

    res.json({
      plan: store.plan,
      status: store.subscription_status,
      startedAt: store.subscription_started_at,
      expiresAt: store.subscription_expires_at,
      active: isSubscriptionActive(store),
    })
  }),
)

billingRouter.post(
  '/subscription/checkout',
  authenticate(true),
  route(async (req, res) => {
    const plan = req.body?.plan ?? 'pro'
    const interval = req.body?.interval ?? 'month'

    if (plan !== 'pro' || interval !== 'month') {
      throw new HttpError(400, 'Неподдерживаемый тариф', 'unsupported_subscription')
    }

    const store = one('select * from stores where user_id = ? order by created_at asc limit 1', req.user.id)
    if (!store) throw new HttpError(404, 'Магазин не найден')

    if (isSubscriptionActive(store)) {
      throw new HttpError(409, 'Подписка Pro уже активна', 'already_pro')
    }

    const credentials = resolveCredentials()
    assertCredentials(credentials)

    const returnUrl = new URL(config.yookassaReturnUrl)
    returnUrl.searchParams.set('subscription', 'success')

    const { ok, json, text } = await yookassaRequest('/payments', {
      method: 'POST',
      idempotenceKey: randomUUID(),
      body: {
        amount: { value: config.yookassaProPrice, currency: 'RUB' },
        capture: true,
        confirmation: { type: 'redirect', return_url: returnUrl.toString() },
        description: `Подписка Pro для магазина #${store.id}`,
        save_payment_method: true,
        metadata: {
          user_id: req.user.id,
          store_id: store.id,
          plan,
          interval,
          payment_type: 'initial',
        },
      },
    })

    if (!ok || !json?.id || !json?.confirmation?.confirmation_url) {
      console.error('[billing] yookassa create failed', text)
      throw new HttpError(502, json?.description || 'Не удалось создать платёж', 'yookassa_failed')
    }

    res.json({
      paymentId: json.id,
      status: json.status,
      confirmationUrl: json.confirmation.confirmation_url,
      amount: config.yookassaProPrice,
      mode: credentials.mode,
    })
  }),
)

function deactivateStore(storeId, reason) {
  transaction(() => {
    run(
      `update stores set plan = 'free', theme = 'minimal', subscription_status = 'inactive'
        where id = ?`,
      storeId,
    )

    const current = one('select failed_attempts from store_subscriptions_private where store_id = ?', storeId)
    const now = nowIso()

    run(
      `insert into store_subscriptions_private (store_id, failed_attempts, last_failure_at, last_payment_status, cancellation_reason, created_at, updated_at)
       values (?, ?, ?, 'canceled', ?, ?, ?)
       on conflict (store_id) do update set
         failed_attempts = excluded.failed_attempts,
         last_failure_at = excluded.last_failure_at,
         last_payment_status = 'canceled',
         cancellation_reason = excluded.cancellation_reason,
         updated_at = excluded.updated_at`,
      storeId,
      (current?.failed_attempts ?? 0) + 1,
      now,
      reason ?? null,
      now,
      now,
    )
  })
}

function activateStore(storeId, payment, { paymentType = 'initial', amount } = {}) {
  transaction(() => {
    const store = one('select subscription_expires_at from stores where id = ?', storeId)
    if (!store) throw new Error('store_not_found')

    const now = nowIso()
    const currentExpiry = store.subscription_expires_at
    const baseDate =
      currentExpiry && new Date(currentExpiry).getTime() > Date.now() ? currentExpiry : now
    const periodEnd = addMonths(baseDate, 1)
    const paymentMethodId =
      payment?.payment_method?.saved && payment?.payment_method?.id ? payment.payment_method.id : null

    run(
      `update stores set plan = 'pro', subscription_status = 'active',
         subscription_started_at = ?, subscription_expires_at = ?
       where id = ?`,
      now,
      periodEnd,
      storeId,
    )

    run(
      `insert into store_subscriptions_private
         (store_id, payment_method_id, last_payment_id, last_payment_status, last_payment_at,
          failed_attempts, last_failure_at, cancellation_reason, created_at, updated_at)
       values (?, ?, ?, ?, ?, 0, null, null, ?, ?)
       on conflict (store_id) do update set
         payment_method_id = coalesce(excluded.payment_method_id, store_subscriptions_private.payment_method_id),
         last_payment_id = excluded.last_payment_id,
         last_payment_status = excluded.last_payment_status,
         last_payment_at = excluded.last_payment_at,
         failed_attempts = 0,
         last_failure_at = null,
         cancellation_reason = null,
         updated_at = excluded.updated_at`,
      storeId,
      paymentMethodId,
      payment?.id ?? null,
      payment?.status ?? null,
      payment?.created_at ?? now,
      now,
      now,
    )

    logPayment({
      storeId,
      payment,
      paymentType,
      amount: amount ?? Number(config.yookassaProPrice),
      periodStart: baseDate,
      periodEnd,
      paid: Boolean(payment?.paid),
    })
  })
}

function logPayment({ storeId, payment, paymentType, amount, periodStart, periodEnd, paid, failureReason }) {
  const now = nowIso()
  const id = payment?.id ?? randomUUID()

  run(
    `insert into subscription_payments
       (store_id, yookassa_payment_id, payment_type, status, amount, currency, paid, plan,
        billing_interval, period_start, period_end, paid_at, processed_at, payment_method_id,
        failure_reason, metadata, payload, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict (yookassa_payment_id) do update set
       status = excluded.status,
       paid = excluded.paid,
       period_start = coalesce(excluded.period_start, subscription_payments.period_start),
       period_end = coalesce(excluded.period_end, subscription_payments.period_end),
       processed_at = excluded.processed_at,
       failure_reason = excluded.failure_reason,
       payload = excluded.payload,
       updated_at = excluded.updated_at`,
    storeId,
    id,
    paymentType,
    payment?.status ?? 'unknown',
    amount,
    payment?.amount?.currency ?? 'RUB',
    paid ? 1 : 0,
    payment?.metadata?.plan ?? 'pro',
    payment?.metadata?.interval ?? 'month',
    periodStart ?? null,
    periodEnd ?? null,
    payment?.created_at ?? now,
    now,
    payment?.payment_method?.id ?? null,
    failureReason ?? null,
    JSON.stringify(payment?.metadata ?? {}),
    JSON.stringify(payment ?? {}),
    now,
    now,
  )
}

billingRouter.post(
  '/webhooks/yookassa',
  route(async (req, res) => {
    const notification = req.body ?? {}
    const paymentId = notification?.object?.id

    if (!paymentId) throw new HttpError(400, 'Некорректное уведомление')

    // Never trust the notification body: read the payment from the API.
    const { ok, json: payment, text } = await yookassaRequest(`/payments/${paymentId}`)
    if (!ok || !payment?.id) {
      console.error('[billing] webhook verification failed', text)
      throw new HttpError(502, 'Не удалось проверить платёж')
    }

    const storeId = payment.metadata?.store_id
    const plan = payment.metadata?.plan
    const paymentType = payment.metadata?.payment_type ?? 'initial'

    if (!storeId || plan !== 'pro') {
      return res.json({ ok: true, ignored: true, reason: 'invalid_metadata' })
    }

    const store = one('select id from stores where id = ?', storeId)
    if (!store) throw new HttpError(404, 'Магазин не найден')

    if (payment.status === 'canceled') {
      const reason = payment.cancellation_details?.reason ?? 'canceled'
      logPayment({
        storeId,
        payment,
        paymentType,
        amount: Number(payment.amount?.value ?? 0),
        paid: false,
        failureReason: reason,
      })
      deactivateStore(storeId, reason)
      return res.json({ ok: true, status: 'inactive' })
    }

    if (payment.status !== 'succeeded' || !payment.paid) {
      return res.json({ ok: true, ignored: true, status: payment.status })
    }

    activateStore(storeId, payment, {
      paymentType,
      amount: Number(payment.amount?.value ?? config.yookassaProPrice),
    })

    res.json({ ok: true, status: 'active' })
  }),
)

async function createRenewalPayment(paymentMethodId, storeId) {
  const credentials = resolveCredentials()
  assertCredentials(credentials)

  const { ok, json, text } = await yookassaRequest('/payments', {
    method: 'POST',
    idempotenceKey: randomUUID(),
    body: {
      amount: { value: config.yookassaProPrice, currency: 'RUB' },
      capture: true,
      payment_method_id: paymentMethodId,
      description: `Продление подписки Pro для магазина #${storeId}`,
      metadata: { store_id: storeId, plan: 'pro', interval: 'month', payment_type: 'renewal' },
    },
  })

  if (!ok || !json?.id) {
    throw new Error(json?.cancellation_details?.reason || text || 'yookassa_renewal_failed')
  }

  return json
}

export async function processRenewals() {
  const now = nowIso()
  const stores = allDueStores(now)
  let renewed = 0
  let deactivated = 0
  const failures = []

  for (const store of stores) {
    const privateRow = one(
      'select payment_method_id from store_subscriptions_private where store_id = ?',
      store.id,
    )

    if (!privateRow?.payment_method_id) {
      deactivateStore(store.id, 'missing_saved_payment_method')
      deactivated += 1
      continue
    }

    try {
      const payment = await createRenewalPayment(privateRow.payment_method_id, store.id)

      if (payment.status === 'succeeded' && payment.paid) {
        activateStore(store.id, payment, {
          paymentType: 'renewal',
          amount: Number(payment.amount?.value ?? config.yookassaProPrice),
        })
        renewed += 1
        continue
      }

      const reason = payment.cancellation_details?.reason ?? payment.status
      logPayment({
        storeId: store.id,
        payment,
        paymentType: 'renewal',
        amount: Number(payment.amount?.value ?? 0),
        paid: false,
        failureReason: reason,
      })
      deactivateStore(store.id, reason)
      deactivated += 1
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown_renewal_error'
      failures.push({ storeId: store.id, reason })
      deactivateStore(store.id, reason)
      deactivated += 1
    }
  }

  return { processed: stores.length, renewed, deactivated, failures }
}

function allDueStores(now) {
  return all(
    `select id from stores
      where plan = 'pro' and subscription_status = 'active'
        and subscription_expires_at is not null
        and subscription_expires_at <= ?`,
    now,
  )
}

billingRouter.post(
  '/internal/renewals',
  route(async (req, res) => {
    const token = req.headers['x-internal-token']
    if (!config.internalToken || token !== config.internalToken) {
      throw new HttpError(403, 'Недостаточно прав')
    }

    res.json({ ok: true, ...(await processRenewals()) })
  }),
)
