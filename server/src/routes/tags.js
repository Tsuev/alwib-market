import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { all, jsonParse, one, run, transaction } from '../db.js'
import { authenticate } from '../auth.js'
import { HttpError, requireString, route } from '../http.js'
import { tagToApi } from '../serializers.js'
import { assertStoreOwner } from './products.js'

export const tagsRouter = Router()

const TAG_NAME_LIMIT = 32

const sanitize = (name) => name.replace(/\s+/g, ' ').trim()
const normalize = (name) => sanitize(name).toLocaleLowerCase('ru-RU')

function dedupeNames(names) {
  const result = []
  const seen = new Set()

  for (const raw of names) {
    if (typeof raw !== 'string') continue
    const name = sanitize(raw)
    if (!name) continue
    const key = normalize(name)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(name.slice(0, TAG_NAME_LIMIT))
  }

  return result
}

function listTags(storeId) {
  return all('select * from store_tags where store_id = ? order by name asc', storeId)
}

tagsRouter.get(
  '/stores/:storeId/tags',
  authenticate(true),
  route(async (req, res) => {
    const store = assertStoreOwner(req.params.storeId, req.user.id)
    res.json({ tags: listTags(store.id).map(tagToApi) })
  }),
)

tagsRouter.post(
  '/stores/:storeId/tags/ensure',
  authenticate(true),
  route(async (req, res) => {
    const store = assertStoreOwner(req.params.storeId, req.user.id)
    const names = dedupeNames(Array.isArray(req.body?.names) ? req.body.names : [])

    const ensured = transaction(() => {
      for (const name of names) {
        run(
          `insert into store_tags (id, store_id, name, normalized_name, created_at)
           values (?, ?, ?, ?, ?)
           on conflict (store_id, normalized_name) do nothing`,
          randomUUID(),
          store.id,
          name,
          normalize(name),
          new Date().toISOString(),
        )
      }
      return listTags(store.id)
    })

    res.json({ tags: ensured.map(tagToApi) })
  }),
)

tagsRouter.post(
  '/stores/:storeId/tags',
  authenticate(true),
  route(async (req, res) => {
    const store = assertStoreOwner(req.params.storeId, req.user.id)
    const name = sanitize(requireString(req.body?.name, { name: 'name', max: TAG_NAME_LIMIT })).slice(
      0,
      TAG_NAME_LIMIT,
    )

    run(
      `insert into store_tags (id, store_id, name, normalized_name, created_at)
       values (?, ?, ?, ?, ?)
       on conflict (store_id, normalized_name) do nothing`,
      randomUUID(),
      store.id,
      name,
      normalize(name),
      new Date().toISOString(),
    )

    const row = one(
      'select * from store_tags where store_id = ? and normalized_name = ?',
      store.id,
      normalize(name),
    )

    res.status(201).json({ tag: tagToApi(row) })
  }),
)

function applyToProducts(storeId, updater) {
  const products = all('select id, tags from products where store_id = ?', storeId)

  for (const product of products) {
    const tags = jsonParse(product.tags, [])
    const next = updater(tags)
    if (JSON.stringify(next) !== JSON.stringify(tags)) {
      run('update products set tags = ? where id = ?', JSON.stringify(next), product.id)
    }
  }
}

tagsRouter.patch(
  '/tags/:id',
  authenticate(true),
  route(async (req, res) => {
    const row = one('select * from store_tags where id = ?', req.params.id)
    if (!row) throw new HttpError(404, 'Тег не найден')
    assertStoreOwner(row.store_id, req.user.id)

    const name = sanitize(requireString(req.body?.name, { name: 'name', max: TAG_NAME_LIMIT })).slice(
      0,
      TAG_NAME_LIMIT,
    )
    const normalized = normalize(name)
    const previousName = row.name

    const clash = one(
      'select 1 as ok from store_tags where store_id = ? and normalized_name = ? and id <> ?',
      row.store_id,
      normalized,
      row.id,
    )
    if (clash) throw new HttpError(409, 'Такой тег уже есть')

    transaction(() => {
      run(
        'update store_tags set name = ?, normalized_name = ? where id = ?',
        name,
        normalized,
        row.id,
      )
      if (previousName !== name) {
        applyToProducts(row.store_id, (tags) =>
          tags.map((tag) => (tag === previousName ? name : tag)),
        )
      }
    })

    res.json({ tag: tagToApi(one('select * from store_tags where id = ?', row.id)) })
  }),
)

tagsRouter.delete(
  '/tags/:id',
  authenticate(true),
  route(async (req, res) => {
    const row = one('select * from store_tags where id = ?', req.params.id)
    if (!row) throw new HttpError(404, 'Тег не найден')
    assertStoreOwner(row.store_id, req.user.id)

    transaction(() => {
      run('delete from store_tags where id = ?', row.id)
      applyToProducts(row.store_id, (tags) => tags.filter((tag) => tag !== row.name))
    })

    res.status(204).end()
  }),
)
