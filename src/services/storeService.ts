import { useSupabase } from '@/composables/useSupabase'
import type { Plan, StoreData } from '@/types/types'
import { getFallbackFreeThemeId } from '@/services/subscriptionEntitlements'

const { supabase } = useSupabase()

const STORE_SELECT = [
  'id',
  'user_id',
  'name',
  'slug',
  'description',
  'logo_url',
  'banner_url',
  'theme',
  'whatsapp',
  'telegram',
  'plan',
  'subscription_status',
  'subscription_expires_at',
  'views',
  'created_at',
].join(', ')

interface DbStore {
  id: string
  user_id: string
  name: string | null
  slug: string | null
  description: string | null
  logo_url: string | null
  banner_url: string | null
  theme: string | null
  whatsapp: string | null
  telegram: string | null
  plan: string | null
  subscription_status: string | null
  subscription_expires_at: string | null
  views: number | null
  created_at: string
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

function fromDb(row: DbStore): StoreData & { id: string; theme: string } {
  return {
    id: row.id,
    name: row.name || '',
    domain: row.slug || '',
    description: row.description || '',
    photo: row.logo_url || null,
    banner: row.banner_url || null,
    theme: row.theme || 'minimal',
    whatsapp: row.whatsapp || null,
    telegram: row.telegram || null,
    plan: (row.plan as Plan) || 'free',
    subscriptionStatus: (row.subscription_status as StoreData['subscriptionStatus']) || 'inactive',
    subscriptionExpiresAt: row.subscription_expires_at || null,
    views: row.views ?? 0,
  }
}

export async function loadStore(
  userId: string,
): Promise<(StoreData & { id: string; theme: string }) | null> {
  const { data, error } = await supabase
    .from('stores')
    .select(STORE_SELECT)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data ? fromDb(data as unknown as DbStore) : null
}

export async function loadStoreBySlug(
  slug: string,
): Promise<(StoreData & { id: string; theme: string }) | null> {
  const { data, error } = await supabase
    .from('stores')
    .select(STORE_SELECT)
    .eq('slug', slug)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data ? fromDb(data as unknown as DbStore) : null
}

export async function loadStoreCatalogPage(
  offset = 0,
  { search = '', sort = 'views-desc' }: StoreCatalogOptions = {},
): Promise<StoreCatalogPage> {
  // PostgREST reads commas/parens as filter syntax and `%` as a wildcard, so
  // drop them from user input instead of trying to escape them.
  const term = search.replace(/[,()%\\*"]/g, ' ').trim()

  let query = supabase
    .from('stores')
    .select('id, name, slug, description, logo_url, views')
    .not('slug', 'is', null)
    .neq('slug', '')

  if (term) {
    query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%`)
  }

  // Fetch one extra row to determine whether another page is available without a count query.
  const { data, error } = await query
    .order('views', { ascending: sort === 'views-asc' })
    .order('created_at', { ascending: false })
    .range(offset, offset + STORE_CATALOG_PAGE_SIZE)

  if (error) throw new Error(error.message)

  const rows = (data ?? []) as Pick<
    DbStore,
    'id' | 'name' | 'slug' | 'description' | 'logo_url' | 'views'
  >[]
  return {
    stores: rows.slice(0, STORE_CATALOG_PAGE_SIZE).map((row) => ({
      id: row.id,
      name: row.name?.trim() || 'Магазин',
      slug: row.slug ?? '',
      description: row.description?.trim() || 'Описание магазина пока не добавлено.',
      logoUrl: row.logo_url,
      views: row.views ?? 0,
    })),
    hasMore: rows.length > STORE_CATALOG_PAGE_SIZE,
  }
}

export async function updateTheme(storeId: string, theme: string): Promise<void> {
  const { error } = await supabase
    .from('stores')
    .update({ theme })
    .eq('id', storeId)

  if (error) throw new Error(error.message)
}

export async function saveStore(
  data: StoreData,
  userId: string,
  theme: string,
): Promise<StoreData & { id: string; theme: string }> {
  const row = {
    user_id: userId,
    name: data.name,
    slug: data.domain || null,
    description: data.description || null,
    logo_url: data.photo || null,
    banner_url: data.banner || null,
    theme,
    whatsapp: data.whatsapp || null,
    telegram: data.telegram || null,
  }

  if (data.id) {
    const { data: saved, error } = await supabase
      .from('stores')
      .update(row)
      .eq('id', data.id)
      .select(STORE_SELECT)
      .single()
    if (error) throw new Error(error.message)
    return fromDb(saved as unknown as DbStore)
  } else {
    const { data: saved, error } = await supabase
      .from('stores')
      .insert(row)
      .select(STORE_SELECT)
      .single()
    if (error) throw new Error(error.message)
    return fromDb(saved as unknown as DbStore)
  }
}

export async function applyFreePlanFallbacks(
  storeId: string,
): Promise<StoreData & { id: string; theme: string }> {
  const { data, error } = await supabase
    .from('stores')
    .update({
      plan: 'free',
      theme: getFallbackFreeThemeId(),
      subscription_status: 'inactive',
    })
    .eq('id', storeId)
    .select(STORE_SELECT)
    .single()

  if (error) throw new Error(error.message)
  return fromDb(data as unknown as DbStore)
}
