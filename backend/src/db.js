import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(__dirname, '../..')
export const DB_DIR = path.join(ROOT, 'database')
export const DB_PATH = path.join(DB_DIR, 'petdesk.db')
export const UPLOADS_DIR = path.join(__dirname, '../uploads')

let db

function runSqlFile(database, filePath) {
  database.exec(fs.readFileSync(filePath, 'utf8'))
}

/** Reset DB when schema version changes (local prototype). */
const SCHEMA_VERSION = '3-med-prompt'

export function openDatabase() {
  fs.mkdirSync(DB_DIR, { recursive: true })
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })

  const metaPath = path.join(DB_DIR, '.schema-version')
  const current = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf8').trim() : ''
  if (current !== SCHEMA_VERSION && fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH)
  }

  db = new DatabaseSync(DB_PATH)
  db.exec('PRAGMA foreign_keys = ON;')
  runSqlFile(db, path.join(DB_DIR, 'schema.sql'))

  const providerCount = db.prepare('SELECT COUNT(*) AS c FROM providers').get().c
  if (providerCount === 0) {
    runSqlFile(db, path.join(DB_DIR, 'seed.sql'))
  }

  fs.writeFileSync(metaPath, SCHEMA_VERSION)
  return db
}

export function getDb() {
  if (!db) return openDatabase()
  return db
}

export function resetDatabase() {
  if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH)
  const metaPath = path.join(DB_DIR, '.schema-version')
  if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath)
  return openDatabase()
}

export { randomUUID }
