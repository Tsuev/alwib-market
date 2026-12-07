import { randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { nowIso, one, run } from './db.js'
import { HttpError } from './http.js'

const BCRYPT_ROUNDS = 10

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS)
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash)

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  })
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret)
  } catch {
    return null
  }
}

export function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.created_at,
    emailConfirmed: Boolean(user.email_confirmed_at),
  }
}

export function findUserById(id) {
  return one('select * from users where id = ?', id)
}

export function findUserByEmail(email) {
  return one('select * from users where lower(email) = lower(?)', email)
}

export function isAdminUser(userId) {
  if (!userId) return false
  return Boolean(one('select 1 as ok from admin_users where user_id = ?', userId))
}

export function syncAdminUsers() {
  const now = nowIso()
  for (const email of config.adminEmails) {
    const user = findUserByEmail(email)
    if (user) {
      run(
        'insert into admin_users (user_id, created_at) values (?, ?) on conflict (user_id) do nothing',
        user.id,
        now,
      )
    }
  }
}

export function createUser({ email, password, confirmed = false }) {
  const existing = findUserByEmail(email)
  if (existing) {
    throw new HttpError(409, 'Пользователь с этим email уже существует')
  }

  const now = nowIso()
  const user = {
    id: randomUUID(),
    email,
    password_hash: password,
    email_confirmed_at: confirmed ? now : null,
    created_at: now,
  }

  run(
    'insert into users (id, email, password_hash, email_confirmed_at, created_at) values (?, ?, ?, ?, ?)',
    user.id,
    user.email,
    user.password_hash,
    user.email_confirmed_at,
    user.created_at,
  )

  if (config.adminEmails.includes(email.toLowerCase())) {
    run('insert into admin_users (user_id, created_at) values (?, ?) on conflict do nothing', user.id, now)
  }

  return findUserById(user.id)
}

const EMAIL_TOKEN_TTL_MS = {
  confirm: 1000 * 60 * 60 * 24 * 3,
  reset: 1000 * 60 * 60,
}

export function issueEmailToken(userId, kind) {
  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  run(
    'insert into email_tokens (token, user_id, kind, expires_at, created_at) values (?, ?, ?, ?, ?)',
    token,
    userId,
    kind,
    new Date(now + EMAIL_TOKEN_TTL_MS[kind]).toISOString(),
    new Date(now).toISOString(),
  )
  return token
}

export function consumeEmailToken(token, kind) {
  const row = one(
    'select * from email_tokens where token = ? and kind = ? and used_at is null',
    token,
    kind,
  )
  if (!row || row.expires_at < nowIso()) {
    throw new HttpError(400, 'Ссылка недействительна или устарела')
  }
  run('update email_tokens set used_at = ? where token = ?', nowIso(), token)
  return row
}

/** Attaches req.user when a valid bearer token is present, never fails. */
export function authenticate(required = true) {
  return (req, _res, next) => {
    const header = req.headers.authorization ?? ''
    const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
    const payload = token ? verifyToken(token) : null
    const user = payload?.sub ? findUserById(payload.sub) : null

    if (!user) {
      if (required) return next(new HttpError(401, 'Требуется вход в аккаунт', 'unauthorized'))
      return next()
    }

    req.user = user
    req.isAdmin = isAdminUser(user.id)
    next()
  }
}

export function requireAdmin(req, _res, next) {
  if (!req.isAdmin) return next(new HttpError(403, 'Недостаточно прав', 'forbidden'))
  next()
}
