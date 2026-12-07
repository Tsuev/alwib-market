export class HttpError extends Error {
  constructor(status, message = 'Ошибка запроса', code = undefined) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Wraps an async express handler so rejections reach the error middleware. */
export const route = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next)

export function requireString(value, { name = 'value', min = 1, max = 255, trim = true } = {}) {
  if (typeof value !== 'string') {
    throw new HttpError(400, `Поле «${name}» обязательно`)
  }
  const normalized = trim ? value.trim() : value
  if (normalized.length < min) {
    throw new HttpError(400, `Поле «${name}» слишком короткое`)
  }
  if (normalized.length > max) {
    throw new HttpError(400, `Поле «${name}» слишком длинное`)
  }
  return normalized
}

export function optionalString(value, { name = 'value', max = 10_000 } = {}) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') {
    throw new HttpError(400, `Поле «${name}» должно быть строкой`)
  }
  const normalized = value.trim()
  if (!normalized) return null
  if (normalized.length > max) {
    throw new HttpError(400, `Поле «${name}» слишком длинное`)
  }
  return normalized
}

export function requireInt(value, { name = 'value', min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) {
  const normalized = typeof value === 'string' ? Number(value) : value
  if (!Number.isInteger(normalized) || normalized < min || normalized > max) {
    throw new HttpError(400, `Поле «${name}» должно быть целым числом`)
  }
  return normalized
}

export function requireEmail(value) {
  const email = requireString(value, { name: 'email', max: 320 }).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new HttpError(400, 'Некорректный формат email')
  }
  return email
}

export function optionalBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value
  if (value === 'true' || value === 1 || value === '1') return true
  if (value === 'false' || value === 0 || value === '0') return false
  return fallback
}
