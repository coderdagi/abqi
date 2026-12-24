import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { config } from './config'
import { normalizeSqliteRow, returnsRows, translateSqlite } from './sqlite-sql'

export type Row = Record<string, any>

export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount: number }>
  /** Which engine answered — SQLite file database (see config.sqlitePath). */
  engine: 'sqlite'
  /** SQL dialect call sites should assume. Only teachers.ts branches on it. */
  dialect: 'sqlite'
}

let db: Db | null = null

const dir = path.dirname(fileURLToPath(import.meta.url))

/**
 * The schema file is plain DDL — no functions, no semicolons inside string
 * literals — so splitting on ';' is safe. Comments are stripped first
 * because a `--` line may itself contain a semicolon.
 */
function splitStatements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
}

/* ------------------------------------------------------------------ */
/* Idempotent column upgrades                                          */
/* ------------------------------------------------------------------ */

/**
 * Columns added after the first schema release. CREATE TABLE IF NOT EXISTS
 * cannot add them to a table that already exists, so after applying the
 * schema file we check PRAGMA table_info and ALTER TABLE only what is
 * missing. Safe to run on every boot and from `pnpm migrate`.
 */
const COLUMN_ADDITIONS: { table: string; column: string; definition: string }[] = [
  { table: 'users', column: 'email_verified_at', definition: 'TEXT' },
  { table: 'users', column: 'verification_code_hash', definition: 'TEXT' },
  { table: 'users', column: 'verification_code_expires_at', definition: 'TEXT' },
  { table: 'users', column: 'verification_attempts', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'users', column: 'verification_last_sent_at', definition: 'TEXT' },
  { table: 'users', column: 'password_reset_code_hash', definition: 'TEXT' },
  { table: 'users', column: 'password_reset_expires_at', definition: 'TEXT' },
  { table: 'users', column: 'password_reset_attempts', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'users', column: 'password_reset_last_sent_at', definition: 'TEXT' },
  { table: 'teachers', column: 'created_at', definition: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" },
  { table: 'teachers', column: 'updated_at', definition: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" },
  { table: 'children', column: 'created_at', definition: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" },
  { table: 'children', column: 'updated_at', definition: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" },
  { table: 'bookings', column: 'learner_id', definition: 'TEXT' },
  { table: 'bookings', column: 'created_at', definition: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" },
  { table: 'bookings', column: 'updated_at', definition: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))" },
  { table: 'notifications', column: 'user_id', definition: 'TEXT' },
]

async function ensureColumns(database: Db): Promise<void> {
  let added = 0
  const tables = [...new Set(COLUMN_ADDITIONS.map((c) => c.table))]
  const existing = new Set<string>()
  for (const table of tables) {
    const { rows } = await database.query(`PRAGMA table_info(${table})`)
    for (const row of rows) existing.add(`${table}.${row.name}`)
  }
  for (const { table, column, definition } of COLUMN_ADDITIONS) {
    if (existing.has(`${table}.${column}`)) continue
    await database.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    added++
  }
  await database.query(
    'CREATE INDEX IF NOT EXISTS idx_bookings_learner ON bookings (learner_id)',
  )
  await database.query(
    'CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id)',
  )
  if (added > 0) console.log(`[db] added ${added} missing column(s)`)
}

/**
 * Initialise the SQLite file database (Node's built-in `node:sqlite` — no
 * native module to compile on Plesk, no database server, user or password).
 *
 * The file lives at config.sqlitePath (env SQLITE_PATH; default
 * ../abqi-data/abqi.db next to the app root, outside the git deploy
 * directory so redeploys cannot overwrite it). Parent directories are
 * created automatically. Then the schema is applied idempotently
 * (CREATE TABLE/INDEX IF NOT EXISTS). Seeding is done separately by
 * seed.ts so the API can boot fast.
 *
 * Single-process assumption: run ONE app instance against the file.
 * Back it up by copying the .db file (plus -wal/-shm if present) while
 * the app is stopped, or on a schedule.
 */
export async function initDb(): Promise<Db> {
  if (db) return db

  fs.mkdirSync(path.dirname(config.sqlitePath), { recursive: true })
  const sqlite = new DatabaseSync(config.sqlitePath)
  // WAL: readers don't block the writer; busy_timeout rides out brief locks.
  sqlite.exec('PRAGMA journal_mode = WAL')
  sqlite.exec('PRAGMA foreign_keys = ON')
  sqlite.exec('PRAGMA busy_timeout = 5000')

  db = {
    engine: 'sqlite',
    dialect: 'sqlite',
    query: async (sql, params = []) => {
      const translated = translateSqlite(sql, params)
      const statement = sqlite.prepare(translated.sql)
      const values = translated.params as never[]
      if (returnsRows(translated.sql)) {
        const rows = (statement.all(...values) as Row[]).map((r) =>
          normalizeSqliteRow({ ...r }),
        )
        return { rows, rowCount: rows.length }
      }
      const result = statement.run(...values)
      return { rows: [], rowCount: Number(result.changes) }
    },
  }
  console.log(`[db] using SQLite file database at ${config.sqlitePath}`)

  // Schema (idempotent) — one statement at a time.
  const schema = fs.readFileSync(path.resolve(dir, 'schema.sqlite.sql'), 'utf8')
  const statements = splitStatements(schema)
  for (const statement of statements) {
    await db.query(statement)
  }
  await ensureColumns(db)
  console.log(`[db] schema ensured (${statements.length} statements, sqlite)`)
  return db
}

export function getDb(): Db {
  if (!db) throw new Error('Database not initialised — call initDb() first')
  return db
}
