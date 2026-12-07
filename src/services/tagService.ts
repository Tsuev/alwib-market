import { api } from '@/services/api'
import type { StoreTag } from '@/types/types'

const TAG_NAME_LIMIT = 32

export function sanitizeTagName(name: string): string {
  return name.replace(/\s+/g, ' ').trim()
}

export function normalizeTagName(name: string): string {
  return sanitizeTagName(name).toLocaleLowerCase('ru-RU')
}

export function dedupeTagNames(names: string[]): string[] {
  const result: string[] = []
  const seen = new Set<string>()

  for (const rawName of names) {
    const name = sanitizeTagName(rawName)
    if (!name) continue

    const normalized = normalizeTagName(name)
    if (seen.has(normalized)) continue

    seen.add(normalized)
    result.push(name.slice(0, TAG_NAME_LIMIT))
  }

  return result
}

export function canonicalizeTagNames(names: string[], storeTags: StoreTag[]): string[] {
  const tagByNormalized = new Map(
    storeTags.map((tag) => [normalizeTagName(tag.name), tag.name] as const),
  )

  return dedupeTagNames(names).map(
    (name) => tagByNormalized.get(normalizeTagName(name)) ?? name,
  )
}

export async function loadStoreTags(storeId: string): Promise<StoreTag[]> {
  const data = await api<{ tags: StoreTag[] }>(`/stores/${encodeURIComponent(storeId)}/tags`)
  return data.tags
}

export async function ensureStoreTags(names: string[], storeId: string): Promise<StoreTag[]> {
  const cleanedNames = dedupeTagNames(names)
  if (!cleanedNames.length) return []

  const data = await api<{ tags: StoreTag[] }>(
    `/stores/${encodeURIComponent(storeId)}/tags/ensure`,
    { method: 'POST', body: { names: cleanedNames } },
  )

  return data.tags
}

export async function createStoreTag(name: string, storeId: string): Promise<StoreTag> {
  const cleanedName = sanitizeTagName(name).slice(0, TAG_NAME_LIMIT)
  if (!cleanedName) throw new Error('Введите название тега')

  const data = await api<{ tag: StoreTag }>(`/stores/${encodeURIComponent(storeId)}/tags`, {
    method: 'POST',
    body: { name: cleanedName },
  })

  return data.tag
}

export async function updateStoreTag(id: string, name: string): Promise<StoreTag> {
  const cleanedName = sanitizeTagName(name).slice(0, TAG_NAME_LIMIT)
  if (!cleanedName) throw new Error('Введите название тега')

  // The backend also renames the tag inside products of this store.
  const data = await api<{ tag: StoreTag }>(`/tags/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { name: cleanedName },
  })

  return data.tag
}

export async function deleteStoreTag(id: string): Promise<void> {
  // The backend also strips the tag from products of this store.
  await api(`/tags/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
