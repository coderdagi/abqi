import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'
import { config } from './config'

export type Row = Record<string, any>

export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount: number }>
  /** Which engine answered: 'postgres' (AletCloud / pg) or 'pglite'. */
  engine: 'postgres' | 'pglite'
}

let db: Db | null = null

const dir = path.dirname(fileURLToPath(import.meta.url))

function readSchema(): string {
  return fs.readFileSync(path.resolve(dir, 'schema.sql'), 'utf8')
}

/**
 * PGlite's query() only accepts a single statement per prepared call, so split
 * schema.sql into statements. The file is plain DDL — no functions, no dollar
 * quoting, no semicolons inside string literals — so splitting on ';' is safe.
 */
function splitStatements(sql: string): string[] {
  return sql
    .split(';')
    .map((s) =>
      s
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter(Boolean)
}

/**
 * Initialise the database:
 *  1. connect to DATABASE_URL (pg) when set, otherwise embedded PGlite
 *  2. run schema.sql (idempotent — CREATE TABLE IF NOT EXISTS)
 *
 * Seeding is done separately by seed.ts so the API can boot fast.
 */
export async function initDb(): Promise<Db> {
  if (db) return db

  if (config.databaseUrl) {
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: 10,
      ssl: buildSslConfig(),
    })
    // Fail fast with a readable error if the managed DB is unreachable.
    await pool.query('SELECT 1')
    db = {
      engine: 'postgres',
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

  // Schema (idempotent) — one statement at a time (PGlite requirement).
  const statements = splitStatements(readSchema())
  for (const statement of statements) await db.query(statement)
  console.log(`[db] schema ensured (${statements.length} statements)`)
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
