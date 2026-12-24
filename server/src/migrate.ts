/**
 * Idempotent SQLite migration — safe to run repeatedly:
 *
 *   pnpm --dir server migrate
 *
 * Opens the SQLite file (SQLITE_PATH, default ../abqi-data/abqi.db next to
 * the app root, creating directories/file as needed), applies
 * server/src/schema.sqlite.sql (CREATE TABLE/INDEX IF NOT EXISTS), then
 * adds any columns missing from pre-existing tables (see ensureColumns in
 * db.ts). It never seeds demo data and never drops or rewrites rows.
 * The API also does this automatically on boot; migrate exists so the
 * schema can be applied and verified before starting the API.
 */
import { config } from './config'
import { initDb } from './db'

const db = await initDb()
if (db.engine !== 'sqlite') {
  console.error(`[migrate] expected SQLite, connected to ${db.engine} instead. Aborting.`)
  process.exit(1)
}

const { rows } = await db.query(
  `SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'`,
)
console.log(
  `[migrate] done — ${rows[0]?.n} tables in ${config.sqlitePath}, schema is up to date.`,
)
process.exit(0)
