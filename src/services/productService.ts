import { api } from '@/services/api'
import type { Product } from '@/types/types'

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

function query(path: string, params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const suffix = search.toString()
  return suffix ? `${path}?${suffix}` : path
}

export async function loadProducts(storeId: string, options?: { limit?: number }): Promise<Product[]> {
  const data = await api<{ products: Product[] }>(
    query(`/stores/${encodeURIComponent(storeId)}/products`, { limit: options?.limit }),
  )
  return data.products
}

export async function loadPopularProducts(storeId: string, limit = 3): Promise<Product[]> {
  const data = await api<{ products: Product[] }>(
    query(`/stores/${encodeURIComponent(storeId)}/products/popular`, { limit }),
  )
  return data.products
}

export async function loadProductsPage(
  storeId: string,
  {
    cursor,
    limit,
    sort = 'newest',
  }: { cursor?: ProductCursor; limit: number; sort?: ProductSort },
): Promise<ProductPage> {
  const data = await api<ProductPage>(
    query(`/stores/${encodeURIComponent(storeId)}/products`, {
      limit,
      sort,
      cursorValue: cursor?.value,
      cursorId: cursor?.id,
    }),
  )

  return {
    products: data.products,
    hasMore: data.hasMore,
    nextCursor: data.nextCursor,
  }
}

function toBody(product: Omit<Product, 'id' | 'views'>) {
  return {
    name: product.name,
    description: product.description,
    price: product.price,
    salePrice: product.salePrice,
    tags: product.tags,
    photos: product.photos,
  }
}

export async function saveProduct(
  product: Omit<Product, 'id' | 'views'> & { id?: string },
  storeId: string,
): Promise<Product> {
  if (product.id) {
    const data = await api<{ product: Product }>(`/products/${encodeURIComponent(product.id)}`, {
      method: 'PUT',
      body: toBody(product),
    })
    return data.product
  }

  const data = await api<{ product: Product }>(
    `/stores/${encodeURIComponent(storeId)}/products`,
    { method: 'POST', body: toBody(product) },
  )
  return data.product
}

export async function removeProduct(id: string): Promise<void> {
  await api(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
