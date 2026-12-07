import { ApiError, api, getToken, setToken } from '@/services/api'

export interface AuthUser {
  id: string
  email: string
  createdAt?: string
  emailConfirmed?: boolean
}

export interface AuthSession {
  user: AuthUser
}

export interface AuthResult {
  user: AuthUser | null
  error: string | null
}

const SESSION_CACHE_MS = 30_000

let cachedUser: AuthUser | null = null
let cachedIsAdmin = false
let cachedAt = 0

export function mapAuthError(msg: string): string {
  if (!msg) return 'Что-то пошло не так'
  if (msg.includes('Invalid login credentials')) return 'Неверный email или пароль'
  if (msg.includes('already registered') || msg.includes('уже существует'))
    return 'Пользователь с этим email уже существует'
  if (msg.includes('invalid format') || msg.includes('Invalid email'))
    return 'Некорректный формат email'
  if (msg.includes('rate limit') || msg.includes('Слишком много попыток'))
    return 'Слишком много попыток. Попробуйте позже'
  if (msg.includes('weak_password') || msg.includes('Пароль слишком простой'))
    return 'Пароль слишком простой. Используйте буквы, цифры и символы'
  if (msg.includes('network') || msg.includes('Ошибка сети'))
    return 'Ошибка сети. Проверьте подключение к интернету'
  return msg
}

function cacheSession(user: AuthUser | null, isAdmin = false) {
  cachedUser = user
  cachedIsAdmin = isAdmin
  cachedAt = Date.now()
}

export function invalidateSession(): void {
  cachedUser = null
  cachedIsAdmin = false
  cachedAt = 0
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  try {
    const result = await api<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    })
    setToken(result.token)
    cacheSession(result.user)
    return { user: result.user, error: null }
  } catch (error) {
    return { user: null, error: mapAuthError(error instanceof Error ? error.message : '') }
  }
}

export async function signUp(email: string, password: string): Promise<AuthResult> {
  try {
    const result = await api<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: { email, password },
    })
    setToken(result.token)
    cacheSession(result.user)
    return { user: result.user, error: null }
  } catch (error) {
    return { user: null, error: mapAuthError(error instanceof Error ? error.message : '') }
  }
}

export async function signInWithGoogle(): Promise<{ error: string | null }> {
  return { error: 'Вход через Google пока недоступен' }
}

export async function resetPassword(email: string): Promise<{ error: string | null }> {
  try {
    await api('/auth/password/forgot', { method: 'POST', body: { email } })
    return { error: null }
  } catch (error) {
    return { error: mapAuthError(error instanceof Error ? error.message : '') }
  }
}

export async function resetPasswordWithToken(token: string, password: string): Promise<{ error: string | null }> {
  try {
    await api('/auth/password/reset', { method: 'POST', body: { token, password } })
    invalidateSession()
    setToken(null)
    return { error: null }
  } catch (error) {
    return { error: mapAuthError(error instanceof Error ? error.message : '') }
  }
}

export async function updatePassword(password: string): Promise<{ error: string | null }> {
  try {
    await api('/auth/password/change', { method: 'POST', body: { password } })
    return { error: null }
  } catch (error) {
    return { error: mapAuthError(error instanceof Error ? error.message : '') }
  }
}

export async function getCurrentUser(force = false): Promise<{ user: AuthUser; isAdmin: boolean } | null> {
  if (!getToken()) {
    invalidateSession()
    return null
  }

  if (!force && cachedUser && Date.now() - cachedAt < SESSION_CACHE_MS) {
    return { user: cachedUser, isAdmin: cachedIsAdmin }
  }

  try {
    const result = await api<{ user: AuthUser; isAdmin: boolean }>('/auth/me')
    cacheSession(result.user, result.isAdmin)
    return { user: result.user, isAdmin: result.isAdmin }
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 0)) {
      invalidateSession()
      return null
    }
    // Network hiccup: keep the cached session rather than logging the user out.
    if (cachedUser) return { user: cachedUser, isAdmin: cachedIsAdmin }
    return null
  }
}

/** Kept for the previous `session.user...` call sites. */
export async function getSession(): Promise<AuthSession | null> {
  const current = await getCurrentUser()
  return current ? { user: current.user } : null
}

export async function signOut(): Promise<void> {
  try {
    await api('/auth/logout', { method: 'POST' })
  } catch {
    // Stateless JWT: the local token is what matters.
  }
  setToken(null)
  invalidateSession()
}

let lastPingAt = 0
const PING_INTERVAL_MS = 5 * 60 * 1000

export async function pingActivity(force = false): Promise<void> {
  if (!getToken()) return
  if (!force && Date.now() - lastPingAt < PING_INTERVAL_MS) return
  lastPingAt = Date.now()
  try {
    await api('/activity/ping', { method: 'POST' })
  } catch {
    // Activity tracking must never break the UI.
  }
}

export async function confirmEmail(token: string): Promise<{ error: string | null }> {
  try {
    await api(`/auth/confirm?token=${encodeURIComponent(token)}`)
    invalidateSession()
    return { error: null }
  } catch (error) {
    return { error: mapAuthError(error instanceof Error ? error.message : '') }
  }
}
