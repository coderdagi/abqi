/**
 * Unit + integration tests for the SQLite layer — no installed
 * dependencies needed (Node built-ins only):
 *
 *   pnpm --dir server test
 *   (node --experimental-sqlite --experimental-strip-types --test test/*.test.mjs)
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  normalizeSqliteRow,
  returnsRows,
  toSqliteValue,
  translateSqlite,
} from '../src/sqlite-sql.ts'

test('placeholders are reordered, repeated and now() is rewritten', () => {
  const { sql, params } = translateSqlite(
    'UPDATE users SET name = $2, updated_at = now() WHERE id = $1 AND email = $2',
    ['u-1', 'Hana'],
  )
  assert.equal(
    sql,
    "UPDATE users SET name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND email = ?",
  )
  assert.deepEqual(params, ['Hana', 'u-1', 'Hana'])
  assert.throws(() => translateSqlite('SELECT $3', ['a']), /Missing parameter \$3/)
  // Already-? statements pass through (values still coerced).
  assert.deepEqual(translateSqlite('SELECT ?', [true]), { sql: 'SELECT ?', params: [1] })
})

test('values are coerced for SQLite storage', () => {
  assert.equal(toSqliteValue(true), 1)
  assert.equal(toSqliteValue(false), 0)
  assert.equal(toSqliteValue(undefined), null)
  assert.equal(toSqliteValue(null), null)
  assert.equal(toSqliteValue(['Maths']), '["Maths"]')
  assert.equal(
    toSqliteValue(new Date('2026-12-24T08:00:00.000Z')),
    '2026-12-24T08:00:00.000Z',
  )
})

test('JSON text columns normalise back to values, plain text is untouched', () => {
  const row = normalizeSqliteRow({
    subjects: '["Mathematics"]',
    prefs: '{"theme":"dark"}',
    bio: '[not json]',
    name: 'Hana',
    rating: 4.5,
  })
  assert.deepEqual(row.subjects, ['Mathematics'])
  assert.deepEqual(row.prefs, { theme: 'dark' })
  assert.equal(row.bio, '[not json]')
  assert.equal(row.name, 'Hana')
})

test('row-returning statements are detected', () => {
  assert.equal(returnsRows('SELECT * FROM users'), true)
  assert.equal(returnsRows('INSERT INTO users (id) VALUES (?) RETURNING *'), true)
  assert.equal(returnsRows('UPDATE users SET name = ?'), false)
  assert.equal(returnsRows('DELETE FROM users WHERE id = ?'), false)
})

test('schema applies and auth-shaped statements work end to end', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url))
  const schema = fs.readFileSync(path.resolve(dir, '..', 'src', 'schema.sqlite.sql'), 'utf8')
  const db = new DatabaseSync(':memory:')
  const statements = schema
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
  for (const statement of statements) db.exec(statement)
  // Idempotent: applying again must not throw.
  for (const statement of statements) db.exec(statement)

  const run = (sql, params = []) => {
    const t = translateSqlite(sql, params)
    const stmt = db.prepare(t.sql)
    return returnsRows(t.sql) ? stmt.all(...t.params) : stmt.run(...t.params)
  }

  // Signup insert + duplicate-email ON CONFLICT DO NOTHING + RETURNING.
  const inserted = run(
    `INSERT INTO users (id, email, password_hash, name, role)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING *`,
    ['u-1', 'hana@example.com', 'hash', 'Hana', 'learner'],
  )
  assert.equal(inserted.length, 1)
  assert.match(inserted[0].created_at, /^\d{4}-\d{2}-\d{2}T.*Z$/)
  const duplicate = run(
    `INSERT INTO users (id, email, password_hash, name, role)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING *`,
    ['u-2', 'hana@example.com', 'hash', 'Other', 'learner'],
  )
  assert.equal(duplicate.length, 0)

  // Verify-email style update with now().
  const verified = run(
    `UPDATE users SET email_verified_at = now(), updated_at = now()
     WHERE email = $1 RETURNING *`,
    ['hana@example.com'],
  )
  assert.match(verified[0].email_verified_at, /^\d{4}-\d{2}-\d{2}T.*Z$/)

  // Upsert with EXCLUDED (user_prefs shape).
  run(
    `INSERT INTO user_prefs (email, data, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (email) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    ['hana@example.com', JSON.stringify({ theme: 'dark' })],
  )
  run(
    `INSERT INTO user_prefs (email, data, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (email) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    ['hana@example.com', JSON.stringify({ theme: 'light' })],
  )
  const prefs = run('SELECT data FROM user_prefs WHERE email = $1', ['hana@example.com'])
  assert.equal(normalizeSqliteRow({ ...prefs[0] }).data.theme, 'light')

  // Teacher subject filter via json_each.
  run(
    `INSERT INTO teachers (id, name, subjects, grades, rating, reviews, price_etb, area, online, in_person, verified, bio, free_times, recent_reviews)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    ['t-1', 'Teacher', JSON.stringify(['Mathematics']), '9', 5, 1, 500, 'Bole', true, false, true, 'bio', '[]', '[]'],
  )
  const found = run(
    'SELECT * FROM teachers WHERE EXISTS (SELECT 1 FROM json_each(subjects) WHERE value = $1) AND online = true',
    ['Mathematics'],
  )
  assert.equal(found.length, 1)
  assert.deepEqual(normalizeSqliteRow({ ...found[0] }).subjects, ['Mathematics'])
})
