import { Router } from 'express'
import { nowIso, run } from '../db.js'
import {
  consumeEmailToken,
  createUser,
  findUserByEmail,
  findUserById,
  hashPassword,
  issueEmailToken,
  signToken,
  toPublicUser,
  verifyPassword,
} from '../auth.js'
import { HttpError, requireEmail, requireString, route } from '../http.js'
import { sendConfirmationEmail, sendPasswordResetEmail } from '../mailer.js'
import { authenticate } from '../auth.js'

export const authRouter = Router()

const PASSWORD_MIN = 6
const PASSWORD_MAX = 72

// Very small in-memory throttle for credential guessing.
const attempts = new Map()
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000
const ATTEMPT_LIMIT = 12

function throttleKey(req, email) {
  return `${req.ip ?? 'unknown'}:${email}`
}

function assertNotThrottled(key) {
  const entry = attempts.get(key)
  if (!entry) return
  if (Date.now() - entry.startedAt > ATTEMPT_WINDOW_MS) {
    attempts.delete(key)
    return
  }
  if (entry.count >= ATTEMPT_LIMIT) {
    throw new HttpError(429, 'Слишком много попыток. Попробуйте позже')
  }
}

function registerFailure(key) {
  const entry = attempts.get(key)
  if (!entry || Date.now() - entry.startedAt > ATTEMPT_WINDOW_MS) {
    attempts.set(key, { count: 1, startedAt: Date.now() })
    return
  }
  entry.count += 1
}

function clearFailures(key) {
  attempts.delete(key)
}

function assertPassword(value) {
  const password = requireString(value, { name: 'password', min: PASSWORD_MIN, max: PASSWORD_MAX, trim: false })
  return password
}

authRouter.post(
  '/register',
  route(async (req, res) => {
    const email = requireEmail(req.body?.email)
    const password = assertPassword(req.body?.password)

    const user = createUser({ email, password: await hashPassword(password), confirmed: false })
    const token = issueEmailToken(user.id, 'confirm')

    sendConfirmationEmail(user, token).catch((error) => {
      console.error('[mail] confirmation failed', error)
    })

    res.status(201).json({ token: signToken(user), user: toPublicUser(user) })
  }),
)

authRouter.post(
  '/login',
  route(async (req, res) => {
    const email = requireEmail(req.body?.email)
    const password = requireString(req.body?.password, { name: 'password', max: PASSWORD_MAX, trim: false })
    const key = throttleKey(req, email)

    assertNotThrottled(key)

    const user = findUserByEmail(email)
    const valid = user ? await verifyPassword(password, user.password_hash) : false

    if (!user || !valid) {
      registerFailure(key)
      throw new HttpError(401, 'Неверный email или пароль')
    }

    clearFailures(key)
    run('update users set last_sign_in_at = ? where id = ?', nowIso(), user.id)

    const updated = findUserById(user.id)
    res.json({ token: signToken(updated), user: toPublicUser(updated) })
  }),
)

authRouter.get(
  '/me',
  authenticate(true),
  route(async (req, res) => {
    res.json({ user: toPublicUser(req.user), isAdmin: req.isAdmin })
  }),
)

authRouter.post('/logout', (_req, res) => {
  res.status(204).end()
})

authRouter.post(
  '/password/forgot',
  route(async (req, res) => {
    const email = requireEmail(req.body?.email)
    const user = findUserByEmail(email)

    if (user) {
      const token = issueEmailToken(user.id, 'reset')
      sendPasswordResetEmail(user, token).catch((error) => {
        console.error('[mail] reset failed', error)
      })
    }

    res.status(204).end()
  }),
)

authRouter.post(
  '/password/reset',
  route(async (req, res) => {
    const token = requireString(req.body?.token, { name: 'token', max: 200 })
    const password = assertPassword(req.body?.password)
    const row = consumeEmailToken(token, 'reset')

    run(
      'update users set password_hash = ?, email_confirmed_at = coalesce(email_confirmed_at, ?) where id = ?',
      await hashPassword(password),
      nowIso(),
      row.user_id,
    )

    res.status(204).end()
  }),
)

authRouter.post(
  '/password/change',
  authenticate(true),
  route(async (req, res) => {
    const password = assertPassword(req.body?.password)
    run('update users set password_hash = ? where id = ?', await hashPassword(password), req.user.id)
    res.status(204).end()
  }),
)

authRouter.get(
  '/confirm',
  route(async (req, res) => {
    const token = requireString(req.query?.token, { name: 'token', max: 200 })
    const row = consumeEmailToken(token, 'confirm')
    run('update users set email_confirmed_at = ? where id = ?', nowIso(), row.user_id)
    res.json({ ok: true })
  }),
)

authRouter.get(
  '/admin-check',
  authenticate(true),
  route(async (req, res) => {
    res.json({ isAdmin: req.isAdmin })
  }),
)
