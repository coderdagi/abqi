/**
 * Pure translation helpers for running the existing call-site SQL on SQLite.
 *
 * Call sites were written in a PostgreSQL-flavoured portable subset:
 * `$1, $2` placeholders, `now()`, `ON CONFLICT ... DO NOTHING/UPDATE` with
 * `EXCLUDED.col`, and `RETURNING`. SQLite natively supports ON CONFLICT,
 * EXCLUDED and RETURNING, so only placeholders and now() need rewriting.
 * Kept dependency-free so unit tests can import it without installing
 * anything (see server/test/sqlite.test.mjs).
 */

/** ISO-8601 UTC timestamp expression, matching what JS `toISOString()` sends. */
export const SQLITE_NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"

/**
 * Rewrite one statement for SQLite and reorder its parameters:
 *   $1, $2 (any order, repeats allowed) -> ? with parameters reordered
 *   now()                               -> ISO-8601 UTC strftime expression
 * Statements already using `?` placeholders pass through unchanged.
 */
export function translateSqlite(
  sql: string,
  params: unknown[],
): { sql: string; params: unknown[] } {
  const withNow = sql.replace(/\bnow\(\)/gi, SQLITE_NOW)
  if (!/\$\d+/.test(withNow)) {
    return { sql: withNow, params: params.map(toSqliteValue) }
  }
  const ordered: unknown[] = []
  const text = withNow.replace(/\$(\d+)/g, (_match, n: string) => {
    const idx = Number(n) - 1
    if (idx < 0 || idx >= params.length) {
      throw new Error(`Missing parameter $${n} for statement: ${sql.slice(0, 80)}`)
    }
    ordered.push(params[idx])
    return '?'
  })
  return { sql: text, params: ordered.map(toSqliteValue) }
}

/**
 * Parameter coercion for SQLite: booleans -> 1/0, Dates -> ISO strings,
 * objects/arrays -> JSON text (JSON columns), undefined -> null.
 */
export function toSqliteValue(value: unknown): unknown {
  if (value === undefined) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (value instanceof Date) return value.toISOString()
  if (value !== null && typeof value === 'object') return JSON.stringify(value)
  return value
}

/**
 * SQLite returns JSON columns as text; normalise text-looking JSON back to
 * values so `row.subjects` is always an array, as call sites expect.
 * Plain text that merely starts with a bracket is left alone when it does
 * not parse.
 */
export function normalizeSqliteRow<T extends Record<string, unknown>>(row: T): T {
  for (const key of Object.keys(row)) {
    const value = row[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    const looksJson =
      (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
      (trimmed.startsWith('{') && trimmed.endsWith('}'))
    if (!looksJson) continue
    try {
      row[key] = JSON.parse(value) as T[typeof key]
    } catch {
      /* not actually JSON — leave the text as-is */
    }
  }
  return row
}

/** True when a statement produces rows the caller expects back. */
export function returnsRows(sql: string): boolean {
  const trimmed = sql.trimStart()
  return /^(SELECT|WITH|PRAGMA)\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed)
}
