import { api } from '@/services/api'
import type { Plan, StoreData } from '@/types/types'

interface ApiStore {
  id: string
  name: string
  domain: string
  description: string
  photo: string | null
  banner: string | null
  theme: string
  whatsapp: string | null
  telegram: string | null
  plan: string
  subscriptionStatus: string
  subscriptionExpiresAt: string | null
  views: number
  hidden: boolean
}

export interface StoreCatalogItem {
  id: string
  name: string
  slug: string
  description: string
  logoUrl: string | null
  views: number
}

export interface StoreCatalogPage {
  stores: StoreCatalogItem[]
  hasMore: boolean
}

export type StoreCatalogSort = 'views-desc' | 'views-asc'

export interface StoreCatalogOptions {
  search?: string
  sort?: StoreCatalogSort
}

const STORE_CATALOG_PAGE_SIZE = 24

function fromApi(row: ApiStore): StoreData & { id: string; theme: string } {
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    description: row.description,
    photo: row.photo,
    banner: row.banner,
    theme: row.theme || 'minimal',
    whatsapp: row.whatsapp,
    telegram: row.telegram,
    plan: (row.plan as Plan) || 'free',
    subscriptionStatus: (row.subscriptionStatus as StoreData['subscriptionStatus']) || 'inactive',
    subscriptionExpiresAt: row.subscriptionExpiresAt,
    views: row.views ?? 0,
  }
}

export async function loadStore(): Promise<(StoreData & { id: string; theme: string }) | null> {
  const { store } = await api<{ store: ApiStore | null }>('/stores/me')
  return store ? fromApi(store) : null
}

export async function loadStoreBySlug(
  slug: string,
): Promise<(StoreData & { id: string; theme: string }) | null> {
  try {
    const { store } = await api<{ store: ApiStore }>(`/stores/${encodeURIComponent(slug)}`)
    return fromApi(store)
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) return null
    throw error
  }
}

export async function loadStoreCatalogPage(
  offset = 0,
  { search = '', sort = 'views-desc' }: StoreCatalogOptions = {},
): Promise<StoreCatalogPage> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(STORE_CATALOG_PAGE_SIZE),
    sort,
  })
  if (search.trim()) params.set('search', search.trim())

  const data = await api<{ stores: StoreCatalogItem[]; hasMore: boolean }>(
    `/stores/catalog?${params.toString()}`,
  )

  return {
    stores: data.stores,
    hasMore: data.hasMore,
  }
}

export async function checkSlugAvailable(
  slug: string,
  currentStoreId?: string | null,
): Promise<boolean | null> {
  try {
    const params = new URLSearchParams({ slug })
    if (currentStoreId) params.set('storeId', currentStoreId)

    const data = await api<{ available: boolean }>(`/stores/check-slug?${params.toString()}`)
    return Boolean(data.available)
  } catch {
    return null
  }
}

export async function updateTheme(theme: string): Promise<void> {
  await api('/stores/me/theme', { method: 'PATCH', body: { theme } })
}

export async function saveStore(
  data: StoreData,
  theme = 'minimal',
): Promise<StoreData & { id: string; theme: string }> {
  const { store } = await api<{ store: ApiStore }>('/stores/me', {
    method: 'PUT',
    body: {
      name: data.name,
      domain: data.domain,
      description: data.description,
      photo: data.photo,
      banner: data.banner,
      theme,
      whatsapp: data.whatsapp,
      telegram: data.telegram,
    },
  })

  return fromApi(store)
}

export async function applyFreePlanFallbacks(): Promise<StoreData & { id: string; theme: string }> {
  const { store } = await api<{ store: ApiStore }>('/stores/me/free-fallbacks', { method: 'POST' })
  return fromApi(store)
}
