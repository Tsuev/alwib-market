import { Router } from 'express'
import { all, one, run } from '../db.js'
import { authenticate, requireAdmin } from '../auth.js'
import { HttpError, optionalBoolean, requireString, route } from '../http.js'
import { adminStoreToApi, adminUserToApi } from '../serializers.js'
import { issueEmailToken } from '../auth.js'
import { resetLink, sendPasswordResetEmail } from '../mailer.js'

export const adminRouter = Router()

adminRouter.use(authenticate(true), requireAdmin)

adminRouter.get(
  '/stores',
  route(async (_req, res) => {
    const rows = all(
      `select s.*, u.email as owner_email,
              (select count(*) from products p where p.store_id = s.id) as products_count
         from stores s
         left join users u on u.id = s.user_id
        order by s.created_at desc`,
    )

    res.json({ stores: rows.map(adminStoreToApi) })
  }),
)

adminRouter.get(
  '/users',
  route(async (_req, res) => {
    const rows = all(
      `select u.id, u.email, u.created_at, u.email_confirmed_at, u.last_sign_in_at,
              a.last_seen_at,
              (select count(*) from stores s where s.user_id = u.id) as stores_count
         from users u
         left join user_activity a on a.user_id = u.id
        order by coalesce(a.last_seen_at, u.last_sign_in_at, u.created_at) desc`,
    )

    res.json({ users: rows.map(adminUserToApi) })
  }),
)

adminRouter.post(
  '/stores/:id/hide',
  route(async (req, res) => {
    const id = requireString(req.params.id, { name: 'id', max: 64 })
    const hidden = optionalBoolean(req.body?.hidden ?? true, true)

    const store = one('select id from stores where id = ?', id)
    if (!store) throw new HttpError(404, 'Магазин не найден')

    run('update stores set hidden = ? where id = ?', hidden ? 1 : 0, id)
    res.json({ hidden })
  }),
)

adminRouter.delete(
  '/stores/:id',
  route(async (req, res) => {
    const id = requireString(req.params.id, { name: 'id', max: 64 })
    const store = one('select id from stores where id = ?', id)
    if (!store) throw new HttpError(404, 'Магазин не найден')

    run('delete from stores where id = ?', id)
    res.status(204).end()
  }),
)

adminRouter.post(
  '/users/:id/password-reset',
  route(async (req, res) => {
    const id = requireString(req.params.id, { name: 'id', max: 64 })
    const user = one('select * from users where id = ?', id)
    if (!user) throw new HttpError(404, 'Пользователь не найден')

    const token = issueEmailToken(user.id, 'reset')
    sendPasswordResetEmail(user, token).catch((error) => console.error('[mail] reset failed', error))

    res.json({ link: resetLink(token), expiresInMinutes: 60 })
  }),
)

function startOfDayIso(date) {
  const copy = new Date(date)
  copy.setUTCHours(0, 0, 0, 0)
  return copy
}

function dayKey(date) {
  return date.toISOString().slice(0, 10)
}

function buildDaySeries(days) {
  const today = startOfDayIso(new Date())
  const result = []

  for (let index = days - 1; index >= 0; index -= 1) {
    const date = new Date(today)
    date.setUTCDate(date.getUTCDate() - index)
    result.push(dayKey(date))
  }

  return result
}

function seriesFromRows(days, rows, key = 'count') {
  const byDay = new Map(rows.map((row) => [row.day, row[key]]))
  return days.map((day) => ({ day, value: Number(byDay.get(day) ?? 0) }))
}

adminRouter.get(
  '/stats',
  route(async (req, res) => {
    const days = Math.min(Math.max(Number.parseInt(String(req.query?.days ?? '30'), 10) || 30, 7), 90)
    const dayList = buildDaySeries(days)
    const since = dayList[0]

    const totals = {
      users: one('select count(*) as value from users').value,
      confirmedUsers: one('select count(*) as value from users where email_confirmed_at is not null').value,
      stores: one('select count(*) as value from stores').value,
      publishedStores: one('select count(*) as value from stores where hidden = 0').value,
      hiddenStores: one('select count(*) as value from stores where hidden = 1').value,
      products: one('select count(*) as value from products').value,
      storeViews: one('select coalesce(sum(views), 0) as value from stores').value,
      productViews: one('select coalesce(sum(views), 0) as value from products').value,
    }

    totals.views = totals.storeViews + totals.productViews

    const signups = seriesFromRows(
      dayList,
      all(
        `select date(created_at) as day, count(*) as count from users
          where date(created_at) >= ? group by day`,
        since,
      ),
    )

    const stores = seriesFromRows(
      dayList,
      all(
        `select date(created_at) as day, count(*) as count from stores
          where date(created_at) >= ? group by day`,
        since,
      ),
    )

    const views = seriesFromRows(
      dayList,
      all(
        `select date(created_at) as day, count(*) as count from page_views
          where date(created_at) >= ? group by day`,
        since,
      ),
    )

    const activeUsers = seriesFromRows(
      dayList,
      all(
        `select date(created_at) as day, count(distinct user_id) as count from activity_events
          where date(created_at) >= ? group by day`,
        since,
      ),
    )

    const now = Date.now()
    const countSince = (ms) =>
      one(
        'select count(distinct user_id) as value from activity_events where created_at >= ?',
        new Date(now - ms).toISOString(),
      ).value

    const topStores = all(
      `select s.id, s.name, s.slug, s.views, s.hidden, u.email as owner_email
         from stores s left join users u on u.id = s.user_id
        order by s.views desc limit 5`,
    ).map((row) => ({
      id: row.id,
      name: row.name ?? null,
      slug: row.slug ?? null,
      views: row.views ?? 0,
      hidden: Boolean(row.hidden),
      ownerEmail: row.owner_email ?? null,
    }))

    const plans = all('select plan, count(*) as count from stores group by plan')
    const planBreakdown = Object.fromEntries(plans.map((row) => [row.plan ?? 'free', row.count]))

    res.json({
      days,
      totals,
      active: {
        dau: countSince(24 * 60 * 60 * 1000),
        wau: countSince(7 * 24 * 60 * 60 * 1000),
        mau: countSince(30 * 24 * 60 * 60 * 1000),
      },
      planBreakdown,
      topStores,
      series: {
        signups,
        stores,
        views,
        activeUsers,
      },
      subscriptions: {
        active: one(
          `select count(*) as value from stores
            where plan = 'pro' and subscription_status = 'active'
              and (subscription_expires_at is null or subscription_expires_at > ?)`,
          new Date(now).toISOString(),
        ).value,
        expiringSoon: one(
          `select count(*) as value from stores
            where plan = 'pro' and subscription_status = 'active'
              and subscription_expires_at is not null
              and subscription_expires_at <= ? and subscription_expires_at > ?`,
          new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString(),
          new Date(now).toISOString(),
        ).value,
      },
    })
  }),
)
