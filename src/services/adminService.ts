import { api } from '@/services/api'

export interface AdminStore {
  id: string
  name: string | null
  slug: string | null
  views: number
  plan: string
  hidden: boolean
  createdAt: string
  ownerId: string | null
  ownerEmail: string | null
  productsCount: number
  subscriptionStatus: string
  subscriptionExpiresAt: string | null
}

export interface AdminUser {
  id: string
  email: string
  createdAt: string
  lastSignInAt: string | null
  lastSeenAt: string | null
  storesCount: number
  lastActivityAt: string | null
  emailConfirmed: boolean
}

export interface AdminSeriesPoint {
  day: string
  value: number
}

export interface AdminStats {
  days: number
  totals: {
    users: number
    confirmedUsers: number
    stores: number
    publishedStores: number
    hiddenStores: number
    products: number
    storeViews: number
    productViews: number
    views: number
  }
  active: { dau: number; wau: number; mau: number }
  planBreakdown: Record<string, number>
  topStores: {
    id: string
    name: string | null
    slug: string | null
    views: number
    hidden: boolean
    ownerEmail: string | null
  }[]
  series: {
    signups: AdminSeriesPoint[]
    stores: AdminSeriesPoint[]
    views: AdminSeriesPoint[]
    activeUsers: AdminSeriesPoint[]
  }
  subscriptions: { active: number; expiringSoon: number }
}

export async function loadAdminStores(): Promise<AdminStore[]> {
  const data = await api<{ stores: AdminStore[] }>('/admin/stores')
  return data.stores
}

export async function loadAdminUsers(): Promise<AdminUser[]> {
  const data = await api<{ users: AdminUser[] }>('/admin/users')
  return data.users
}

export async function loadAdminStats(days = 30): Promise<AdminStats> {
  return api<AdminStats>(`/admin/stats?days=${days}`)
}

export async function setStoreHidden(id: string, hidden: boolean): Promise<void> {
  await api(`/admin/stores/${encodeURIComponent(id)}/hide`, {
    method: 'POST',
    body: { hidden },
  })
}

export async function deleteAdminStore(id: string): Promise<void> {
  await api(`/admin/stores/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function createPasswordResetLink(
  userId: string,
): Promise<{ link: string; expiresInMinutes: number }> {
  return api(`/admin/users/${encodeURIComponent(userId)}/password-reset`, { method: 'POST' })
}
