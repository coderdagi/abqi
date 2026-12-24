/**
 * Idempotent MySQL migration — safe to run repeatedly:
 *
 *   DB_HOST=... DB_PORT=3306 DB_USER=... DB_PASSWORD=... DB_NAME=... \
 *     pnpm --dir server migrate
 *
 * Applies server/src/schema.mysql.sql (CREATE TABLE IF NOT EXISTS), then
 * adds any columns/indexes missing from pre-existing tables (see
 * ensureColumns in db.ts). It never seeds demo data and never drops or
 * rewrites existing rows. Refuses to run without MySQL configuration so it
 * cannot silently "migrate" the embedded development database instead.
 */
import { config } from './config'
import { initDb } from './db'

if (!config.db && !config.databaseUrl.startsWith('mysql://')) {
  console.error(
    '[migrate] MySQL is not configured. Set DB_HOST, DB_PORT, DB_USER, ' +
      'DB_PASSWORD and DB_NAME in server/.env (see server/.env.example).',
  )
  process.exit(1)
}

const db = await initDb()
if (db.engine !== 'mysql') {
  console.error(`[migrate] expected MySQL, connected to ${db.engine} instead. Aborting.`)
  process.exit(1)
}

const { rows } = await db.query(
  `SELECT count(*) AS n FROM information_schema.tables
    WHERE table_schema = DATABASE()`,
)
console.log(`[migrate] done — ${rows[0]?.n} tables in the database, schema is up to date.`)
process.exit(0)
