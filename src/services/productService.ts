import { useSupabase } from '@/composables/useSupabase'
import type { Product } from '@/types/types'

const { supabase } = useSupabase()

interface DbProduct {
  id: string
  store_id: string
  name: string
  description: string | null
  tags: string[]
  image_url: string | null
  image_urls: string[]
  price: number
  discount: number
  sale_price: number | null
  views: number | null
  created_at: string
}

type DbProductWrite = Omit<DbProduct, 'id' | 'created_at' | 'views'>

function fromDb(row: DbProduct): Product {
  const photos = row.image_urls.filter(Boolean).slice(0, 3)
  if (!photos.length && row.image_url) photos.push(row.image_url)
  const salePrice =
    row.sale_price && row.sale_price > 0 && row.sale_price < row.price
      ? row.sale_price
      : row.discount > 0
        ? Math.round(row.price * (1 - row.discount / 100))
        : null

  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    price: row.price,
    salePrice,
    tags: row.tags || [],
    photos,
    photo: photos[0] ?? null,
    views: row.views ?? 0,
  }
}

function toDb(
  p: Omit<Product, 'id' | 'views'>,
  storeId: string,
): DbProductWrite {
  const discount =
    p.salePrice && p.salePrice > 0 && p.salePrice < p.price
      ? Math.round((1 - p.salePrice / p.price) * 100)
      : 0
  return {
    store_id: storeId,
    name: p.name,
    description: p.description || null,
    tags: p.tags,
    image_url: p.photos[0] || null,
    image_urls: p.photos.slice(0, 3),
    price: p.price,
    discount,
    sale_price: discount > 0 ? p.salePrice : null,
  }
}

export async function loadProducts(storeId: string, options?: { limit?: number }): Promise<Product[]> {
  let query = supabase
    .from('products')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })

  if (options?.limit) {
    query = query.limit(options.limit)
  }

  const { data, error } = await query

  if (error) throw new Error(error.message)
  return (data as DbProduct[]).map(fromDb)
}

export async function loadPopularProducts(storeId: string, limit = 3): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('store_id', storeId)
    .order('views', { ascending: false })
    .order('id', { ascending: true })
    .limit(limit)

  if (error) throw new Error(error.message)
  return (data as DbProduct[]).map(fromDb)
}

export interface ProductPage {
  products: Product[]
  hasMore: boolean
  nextCursor: ProductCursor | null
}

export type ProductSort = 'newest' | 'price-asc' | 'price-desc'

/**
 * A cursor is based on the same deterministic order as the catalogue query.
 * `id` makes the order stable when several products have the same primary sort value.
 */
export interface ProductCursor {
  value: string | number
  id: string
}

/**
 * Loads one cursor-based catalogue page. Unlike an offset, the cursor does
 * not shift when a newer product is added while the buyer is scrolling.
 */
export async function loadProductsPage(
  storeId: string,
  {
    cursor,
    limit,
    sort = 'newest',
  }: { cursor?: ProductCursor; limit: number; sort?: ProductSort },
): Promise<ProductPage> {
  const sortByPrice = sort !== 'newest'
  const ascending = sort === 'price-asc'
  const cursorColumn = sortByPrice ? 'price' : 'created_at'

  let query = supabase
    .from('products')
    .select('*')
    .eq('store_id', storeId)
    .order(cursorColumn, { ascending })
    .order('id', { ascending })
    // Request one extra row, so we can determine whether another page exists
    // without a separate count query.
    .limit(limit + 1)

  if (cursor) {
    const comparison = ascending ? 'gt' : 'lt'
    query = query.or(
      `${cursorColumn}.${comparison}.${cursor.value},and(${cursorColumn}.eq.${cursor.value},id.${comparison}.${cursor.id})`,
    )
  }

  const { data, error } = await query

  if (error) throw new Error(error.message)

  const rows = (data ?? []) as DbProduct[]
  const pageRows = rows.slice(0, limit)
  const lastRow = pageRows[pageRows.length - 1]

  return {
    products: pageRows.map(fromDb),
    hasMore: rows.length > limit,
    nextCursor: lastRow
      ? { value: sortByPrice ? lastRow.price : lastRow.created_at, id: lastRow.id }
      : null,
  }
}

export async function saveProduct(
  product: Omit<Product, 'id' | 'views'> & { id?: string },
  storeId: string,
): Promise<Product> {
  const row = toDb(product, storeId)

  if (product.id) {
    const { data, error } = await supabase
      .from('products')
      .update(row)
      .eq('id', product.id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return fromDb(data as DbProduct)
  } else {
    const { data, error } = await supabase
      .from('products')
      .insert(row)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return fromDb(data as DbProduct)
  }
}

export async function removeProduct(id: string): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
