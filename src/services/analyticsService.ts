import { api } from '@/services/api'

type AnalyticsTarget =
  | { entity: 'store'; id: string }
  | { entity: 'product'; id: string }

async function incrementViews(target: AnalyticsTarget): Promise<void> {
  await api('/views', { method: 'POST', body: target })
}

export async function trackStoreView(storeId: string): Promise<void> {
  try {
    await incrementViews({ entity: 'store', id: storeId })
  } catch (error) {
    console.error('Failed to track store view', error)
  }
}

export async function trackProductView(productId: string): Promise<void> {
  try {
    await incrementViews({ entity: 'product', id: productId })
  } catch (error) {
    console.error('Failed to track product view', error)
  }
}
