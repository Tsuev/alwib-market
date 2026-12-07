import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { SCHEMA } from './schema.js'

const DB_PATH = process.env.DB_PATH || join(process.cwd(), 'data', 'alwib.db')

mkdirSync(dirname(DB_PATH), { recursive: true })

export const db = new DatabaseSync(DB_PATH)

db.exec('pragma journal_mode = wal;')
db.exec('pragma foreign_keys = on;')
db.exec('pragma busy_timeout = 5000;')
db.exec(SCHEMA)

export const nowIso = () => new Date().toISOString()

export function one(sql, ...params) {
  return db.prepare(sql).get(...params)
}

export function all(sql, ...params) {
  return db.prepare(sql).all(...params)
}

export function run(sql, ...params) {
  return db.prepare(sql).run(...params)
}

export function transaction(fn) {
  db.exec('begin immediate')
  try {
    const result = fn()
    db.exec('commit')
    return result
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

export function jsonParse(value, fallback) {
  if (!value) return fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}
