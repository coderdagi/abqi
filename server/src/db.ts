import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'
import mysql from 'mysql2/promise'
import { config } from './config'

export type Row = Record<string, any>

export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount: number }>
  /** Which engine answered: managed PostgreSQL, embedded PGlite, or MySQL. */
  engine: 'postgres' | 'pglite' | 'mysql'
  /**
   * SQL dialect call sites should assume: 'pg' (PostgreSQL + PGlite) or
   * 'mysql'. Only teachers.ts branches on it — every other statement is
   * written in the portable subset both engines accept, with the MySQL
   * dialect handled by planMysql() below ($n → ?, RETURNING → write + SELECT,
   * ON CONFLICT → INSERT IGNORE / ON DUPLICATE KEY UPDATE).
   */
  dialect: 'pg' | 'mysql'
}

let db: Db | null = null

const dir = path.dirname(fileURLToPath(import.meta.url))

function readSchema(): string {
  const file = db?.dialect === 'mysql' ? 'schema.mysql.sql' : 'schema.sql'
  return fs.readFileSync(path.resolve(dir, file), 'utf8')
}

/**
 * Both schema files are plain DDL — no functions, no dollar quoting, no
 * semicolons inside string literals — so splitting on ';' is safe. Comments
 * are stripped first because a `--` line may itself contain a semicolon.
 * (PGlite's query() only accepts one statement per prepared call.)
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
/* MySQL dialect translation                                           */
/* ------------------------------------------------------------------ */

interface Step {
  sql: string
  params: unknown[]
  /** INSERT IGNORE hit a duplicate — stop and report 0 affected rows. */
  stopIfEmpty?: boolean
}

interface Plan {
  steps: Step[]
  /** Index of the step whose rows are handed back; -1 = write-only. */
  returnsAt: number
}

/** Split on top-level commas (ignores commas inside parens or quotes). */
function splitTopLevel(input: string): string[] {
  const out: string[] = []
  let depth = 0
  let current = ''
  let inString = false
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (ch === "'") inString = !inString
    if (!inString) {
      if (ch === '(') depth++
      else if (ch === ')') depth--
      else if (ch === ',' && depth === 0) {
        out.push(current)
        current = ''
        continue
      }
    }
    current += ch
  }
  if (current.trim()) out.push(current)
  return out
}

function unquote(value: string): string {
  const t = value.trim()
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'")
  return t
}

/** Rewrite PostgreSQL upsert clauses into their MySQL equivalents. */
function translateConflict(sql: string): { sql: string; ignore: boolean } {
  if (/ON\s+CONFLICT\s*(?:\([^)]*\))?\s*DO\s+NOTHING/i.test(sql)) {
    return {
      sql: sql
        .replace(/\s*ON\s+CONFLICT\s*(?:\([^)]*\))?\s*DO\s+NOTHING/i, '')
        .replace(/^(\s*)INSERT\s+INTO/i, '$1INSERT IGNORE INTO'),
      ignore: true,
    }
  }
  const m =
    /ON\s+CONFLICT\s*\([^)]*\)\s*DO\s+UPDATE\s+SET\s+([\s\S]+?)(?=\sRETURNING\b|$)/i.exec(sql)
  if (m) {
    const sets = m[1]
      .split(',')
      .map((assignment) => {
        const mm = /^\s*(\w+)\s*=\s*EXCLUDED\.(\w+)\s*$/i.exec(assignment)
        return mm ? `${mm[1]} = VALUES(${mm[2]})` : assignment
      })
      .join(', ')
    const rewritten =
      sql.slice(0, m.index) + `ON DUPLICATE KEY UPDATE ${sets}` + sql.slice(m.index + m[0].length)
    return { sql: rewritten, ignore: false }
  }
  return { sql, ignore: false }
}

/** Value of the primary key for an INSERT … RETURNING statement. */
function insertKey(
  body: string,
  params: unknown[],
): { col: string; value: unknown } | null {
  const colsMatch = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?(\w+)[`"]?\s*\(([\s\S]*?)\)\s*VALUES/i.exec(body)
  if (!colsMatch) return null
  const cols = colsMatch[2].split(',').map((c) => c.trim().replace(/[`"]/g, ''))
  const valuesStart = body.indexOf('(', colsMatch.index + colsMatch[0].length - 1)
  if (valuesStart < 0) return null
  let depth = 0
  let end = -1
  for (let i = valuesStart; i < body.length; i++) {
    if (body[i] === '(') depth++
    else if (body[i] === ')') {
      depth--
      if (depth === 0) {
        end = i
        break
      }
    }
  }
  if (end < 0) return null
  const tuple = splitTopLevel(body.slice(valuesStart + 1, end))
  const col = cols.includes('id') ? 'id' : cols[0]
  const idx = cols.indexOf(col)
  if (idx < 0 || idx >= tuple.length) return null
  const expr = tuple[idx].trim()
  const ph = /^\$(\d+)$/.exec(expr)
  if (ph) return { col, value: params[Number(ph[1]) - 1] }
  if (expr.startsWith("'")) return { col, value: unquote(expr) }
  return null
}

/** Value of the primary key for UPDATE/DELETE … RETURNING statements. */
function whereKey(body: string, params: unknown[]): { col: string; value: unknown } | null {
  const m = /WHERE\s+[`"]?(\w+)[`"]?\s*=\s*(\$\d+|'[^']*')/i.exec(body)
  if (!m) return null
  const ph = /^\$(\d+)$/.exec(m[2])
  return { col: m[1], value: ph ? params[Number(ph[1]) - 1] : unquote(m[2]) }
}

/**
 * Turn a call-site statement (PostgreSQL `$n` placeholders + RETURNING +
 * ON CONFLICT) into an ordered list of MySQL statements.
 *
 *   UPDATE … RETURNING *          → UPDATE, then SELECT back
 *   INSERT … RETURNING *          → INSERT, then SELECT back by primary key
 *   DELETE … RETURNING cols       → SELECT first, then DELETE
 *   ON CONFLICT DO NOTHING        → INSERT IGNORE (0 affected = duplicate)
 *   ON CONFLICT (c) DO UPDATE …   → ON DUPLICATE KEY UPDATE
 *   $1,$2 (order/duplication)     → `?` with reordered parameters
 */
export function planMysql(sql: string, params: unknown[]): Plan {
  const trimmed = sql.trim()
  const ret = /\sRETURNING\s+([\s\S]+?)\s*$/i.exec(trimmed)
  const returning = ret ? ret[1].trim() : null
  let body = ret ? trimmed.slice(0, ret.index) : trimmed

  const conflict = translateConflict(body)
  body = conflict.sql

  const first = /^\s*(\w+)/.exec(body)?.[1]?.toUpperCase() ?? ''
  const isSelect = first === 'SELECT'

  if (!returning) {
    return {
      steps: [{ sql: body, params, stopIfEmpty: conflict.ignore }],
      returnsAt: isSelect ? 0 : -1,
    }
  }

  const table =
    /^(?:INSERT\s+(?:IGNORE\s+)?INTO|UPDATE|DELETE\s+FROM)\s+[`"]?(\w+)[`"]?/i.exec(body)?.[1]
  if (!table) throw new Error(`MySQL plan: cannot find table in: ${body.slice(0, 80)}`)

  if (first === 'INSERT') {
    const key = insertKey(body, params)
    if (!key) throw new Error(`MySQL plan: cannot find insert key in: ${body.slice(0, 80)}`)
    return {
      steps: [
        { sql: body, params, stopIfEmpty: conflict.ignore },
        { sql: `SELECT ${returning} FROM ${table} WHERE \`${key.col}\` = ?`, params: [key.value] },
      ],
      returnsAt: 1,
    }
  }

  const key = whereKey(body, params)
  if (!key) throw new Error(`MySQL plan: cannot find where key in: ${body.slice(0, 80)}`)
  const select = { sql: `SELECT ${returning} FROM ${table} WHERE \`${key.col}\` = ?`, params: [key.value] }

  if (first === 'DELETE') {
    // the row is gone after the DELETE — read it first
    return { steps: [select, { sql: body, params }], returnsAt: 0 }
  }
  return { steps: [{ sql: body, params }, select], returnsAt: 1 }
}

/** `$n` placeholders → `?`, reordering (and duplicating) parameters. */
function reorderPlaceholders(sql: string, params: unknown[]): [string, unknown[]] {
  // Already-MySQL statements (the SELECT-back steps planMysql generates)
  // carry plain `?` placeholders — just coerce the values.
  if (!/\$\d+/.test(sql)) return [sql, params.map(toMysqlValue)]
  const ordered: unknown[] = []
  const out = sql.replace(/\$(\d+)/g, (_match, n) => {
    const idx = Number(n) - 1
    if (idx < 0 || idx >= params.length) {
      throw new Error(`Missing parameter $${n} for statement: ${sql.slice(0, 80)}`)
    }
    ordered.push(params[idx])
    return '?'
  })
  return [out, ordered.map(toMysqlValue)]
}

/**
 * Parameter coercion for MySQL: booleans → 1/0 (TINYINT columns) and
 * ISO-8601 UTC timestamps (`2026-12-18T12:00:00.000Z`) → the DATETIME
 * literal MySQL expects. The pool runs with `timezone: 'Z'`, so the wall
 * clock we send is read back as the same instant.
 */
function toMysqlValue(v: unknown): unknown {
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string' && v.endsWith('Z') && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
    return `${v.slice(0, 19).replace('T', ' ')}`
  }
  return v
}

/**
 * MySQL returns JSON columns as objects (mysql2) or as their text form
 * depending on version/options — normalise text-looking JSON back to values
 * so `row.subjects` is always an array like the pg `jsonb` driver gives us.
 */
function normalizeMysqlRow(row: Row): Row {
  for (const key of Object.keys(row)) {
    const value = row[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trimStart()
    const looksJson =
      (trimmed.startsWith('[') && value.trimEnd().endsWith(']')) ||
      (trimmed.startsWith('{') && value.trimEnd().endsWith('}'))
    if (looksJson) {
      try {
        row[key] = JSON.parse(value)
      } catch {
        /* not actually JSON — leave the text as-is */
      }
    }
  }
  return row
}

function parseMysqlUrl(url: string) {
  const u = new URL(url)
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
    ssl: u.searchParams.get('ssl') === 'true' ? {} : undefined,
  }
}

/* ------------------------------------------------------------------ */
/* Idempotent column upgrades                                          */
/* ------------------------------------------------------------------ */

/**
 * Columns added after the first schema release. CREATE TABLE IF NOT EXISTS
 * cannot add them to a table that already exists, so after applying the
 * schema file we check INFORMATION_SCHEMA and ALTER TABLE only what is
 * missing. Safe to run on every boot and from `pnpm migrate`. Added
 * reference columns (learner_id, user_id) get an index but no foreign key
 * on pre-existing tables — fresh installs get the FK from the schema file.
 */
const COLUMN_ADDITIONS: { table: string; column: string; mysql: string; pg: string }[] = [
  { table: 'users', column: 'email_verified_at', mysql: 'DATETIME NULL', pg: 'timestamptz' },
  { table: 'users', column: 'verification_code_hash', mysql: 'VARCHAR(255) NULL', pg: 'text' },
  { table: 'users', column: 'verification_code_expires_at', mysql: 'DATETIME NULL', pg: 'timestamptz' },
  { table: 'users', column: 'verification_attempts', mysql: 'INT NOT NULL DEFAULT 0', pg: 'integer NOT NULL DEFAULT 0' },
  { table: 'users', column: 'verification_last_sent_at', mysql: 'DATETIME NULL', pg: 'timestamptz' },
  { table: 'users', column: 'password_reset_code_hash', mysql: 'VARCHAR(255) NULL', pg: 'text' },
  { table: 'users', column: 'password_reset_expires_at', mysql: 'DATETIME NULL', pg: 'timestamptz' },
  { table: 'users', column: 'password_reset_attempts', mysql: 'INT NOT NULL DEFAULT 0', pg: 'integer NOT NULL DEFAULT 0' },
  { table: 'users', column: 'password_reset_last_sent_at', mysql: 'DATETIME NULL', pg: 'timestamptz' },
  { table: 'teachers', column: 'created_at', mysql: 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', pg: 'timestamptz NOT NULL DEFAULT now()' },
  { table: 'teachers', column: 'updated_at', mysql: 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', pg: 'timestamptz NOT NULL DEFAULT now()' },
  { table: 'children', column: 'created_at', mysql: 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', pg: 'timestamptz NOT NULL DEFAULT now()' },
  { table: 'children', column: 'updated_at', mysql: 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', pg: 'timestamptz NOT NULL DEFAULT now()' },
  { table: 'bookings', column: 'learner_id', mysql: 'VARCHAR(64) NULL', pg: 'text' },
  { table: 'bookings', column: 'created_at', mysql: 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', pg: 'timestamptz NOT NULL DEFAULT now()' },
  { table: 'bookings', column: 'updated_at', mysql: 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', pg: 'timestamptz NOT NULL DEFAULT now()' },
  { table: 'notifications', column: 'user_id', mysql: 'VARCHAR(64) NULL', pg: 'text' },
]

const INDEX_ADDITIONS: { name: string; table: string; columns: string }[] = [
  { name: 'idx_bookings_learner', table: 'bookings', columns: 'learner_id' },
  { name: 'idx_notifications_user', table: 'notifications', columns: 'user_id' },
]

async function ensureColumns(database: Db): Promise<void> {
  const schemaExpr = database.dialect === 'mysql' ? 'DATABASE()' : 'current_schema()'
  const { rows } = await database.query(
    `SELECT table_name AS table_name, column_name AS column_name
       FROM information_schema.columns WHERE table_schema = ${schemaExpr}`,
  )
  const existing = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`))
  let added = 0
  for (const { table, column, mysql, pg } of COLUMN_ADDITIONS) {
    if (existing.has(`${table}.${column}`)) continue
    const definition = database.dialect === 'mysql' ? mysql : pg
    await database.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    added++
  }
  for (const { name, table, columns } of INDEX_ADDITIONS) {
    const sql =
      database.dialect === 'mysql'
        ? `CREATE INDEX ${name} ON ${table} (${columns})`
        : `CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${columns})`
    try {
      await database.query(sql)
    } catch (err) {
      const code = (err as { code?: number | string }).code
      if (code !== 1061 && code !== 'ER_DUP_KEYNAME' && code !== 'ER_DUP_INDEX') throw err
    }
  }
  if (added > 0) console.log(`[db] added ${added} missing column(s)`)
}

/**
 * Initialise the database — engine picked by configuration:
 *   DB_HOST/DB_USER/DB_PASSWORD/DB_NAME → MySQL 8 (Plesk / Ethio Telecom)
 *   DATABASE_URL=mysql://…              → MySQL 8 (legacy alternative)
 *   DATABASE_URL=postgres://…           → managed PostgreSQL (AletCloud)
 *   (nothing set, development only)     → embedded PGlite, data in server/data/
 *
 * Then run the matching schema (idempotent — CREATE TABLE IF NOT EXISTS).
 * Seeding is done separately by seed.ts so the API can boot fast.
 */
export async function initDb(): Promise<Db> {
  if (db) return db

  if (config.db || config.databaseUrl.startsWith('mysql://')) {
    const pool = mysql.createPool({
      ...(config.db
        ? {
            host: config.db.host,
            port: config.db.port,
            user: config.db.user,
            password: config.db.password,
            database: config.db.name,
          }
        : parseMysqlUrl(config.databaseUrl)),
      connectionLimit: 5, // shared hosting (Plesk Bronze) — stay modest
      waitForConnections: true,
      // DATETIME values are UTC on the wire (seeds send ISO-8601 Z strings)
      timezone: 'Z',
    })
    await pool.query('SELECT 1')
    db = {
      engine: 'mysql',
      dialect: 'mysql',
      query: async (sql, params = []) => {
        const plan = planMysql(sql, params)
        let returned: Row[] = []
        let lastCount = 0
        for (let i = 0; i < plan.steps.length; i++) {
          const step = plan.steps[i]
          const [text, stepParams] = reorderPlaceholders(step.sql, step.params)
          const result = stepParams.length
            ? await pool.execute(text, stepParams as any[])
            : await pool.query(text)
          const [payload] = result
          if (Array.isArray(payload)) {
            const mapped = payload.map((r) => normalizeMysqlRow(r as Row))
            lastCount = mapped.length
            // only the step the caller asked for supplies the rows — a later
            // DELETE/UPDATE step must not wipe out an earlier SELECT's rows
            if (i === plan.returnsAt) returned = mapped
          } else {
            lastCount = (payload as { affectedRows?: number }).affectedRows ?? 0
            if (i === plan.returnsAt) returned = []
            if (step.stopIfEmpty && lastCount === 0) return { rows: [], rowCount: 0 }
          }
        }
        return { rows: plan.returnsAt >= 0 ? returned : [], rowCount: lastCount }
      },
    }
    const where = config.db
      ? `${config.db.host}:${config.db.port}/${config.db.name}`
      : config.databaseUrl.replace(/:\/\/[^@]*@/, '://***@')
    console.log(`[db] connected to MySQL (${where})`)
  } else if (config.databaseUrl) {
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: 10,
      ssl: buildSslConfig(),
    })
    // Fail fast with a readable error if the managed DB is unreachable.
    await pool.query('SELECT 1')
    db = {
      engine: 'postgres',
      dialect: 'pg',
      query: async (sql, params = []) => {
        const res = await pool.query(sql, params as any[])
        return { rows: res.rows as Row[], rowCount: res.rowCount ?? res.rows.length }
      },
    }
    console.log(`[db] connected to PostgreSQL (${config.databaseUrl.replace(/:\/\/[^@]*@/, '://***@')})`)
  } else {
    const pglite = new PGlite(config.dataDir)
    await pglite.waitReady
    db = {
      engine: 'pglite',
      dialect: 'pg',
      query: async (sql, params = []) => {
        const res = await pglite.query(sql, params as any[])
        return {
          rows: res.rows as Row[],
          rowCount: res.affectedRows ?? res.rows.length,
        }
      },
    }
    console.log(`[db] using embedded PostgreSQL (PGlite) at ${config.dataDir}`)
  }

  // Schema (idempotent) — one statement at a time.
  const statements = splitStatements(readSchema())
  for (const statement of statements) {
    try {
      await db.query(statement)
    } catch (err) {
      // MySQL has no `CREATE INDEX IF NOT EXISTS` — 1061 = already exists.
      const code = (err as { code?: number | string }).code
      const duplicateIndex =
        code === 1061 || code === 'ER_DUP_KEYNAME' || code === 'ER_DUP_INDEX'
      if (db.dialect === 'mysql' && duplicateIndex) continue
      // An index over a column ensureColumns() is about to add to a
      // pre-existing table (ER_BAD_FIELD_ERROR) — the index is created
      // right after the column below.
      const missingColumn =
        code === 1054 || code === 'ER_BAD_FIELD_ERROR' || code === '42703'
      if (missingColumn && /^CREATE INDEX/i.test(statement)) continue
      throw err
    }
  }
  await ensureColumns(db)
  console.log(`[db] schema ensured (${statements.length} statements, ${db.dialect})`)
  return db
}

function buildSslConfig(): pg.ClientConfig['ssl'] {
  if (config.sslMode === 'disable') return false
  if (config.sslRootCert) {
    // sslmode=verify-full with the AletCloud-managed CA
    return { ca: fs.readFileSync(config.sslRootCert), rejectUnauthorized: true }
  }
  // No CA supplied yet (e.g. local dev) — encrypt but don't verify the chain.
  return { rejectUnauthorized: false }
}

export function getDb(): Db {
  if (!db) throw new Error('Database not initialised — call initDb() first')
  return db
}
