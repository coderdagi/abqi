import { describe, expect, it } from 'vitest'
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/
describe('manual account username', () => {
  it('accepts simple usernames', () => {
    expect(USERNAME_RE.test('abebe.k')).toBe(true)
    expect(USERNAME_RE.test('parent_01')).toBe(true)
  })
  it('rejects emails, spaces and short names', () => {
    expect(USERNAME_RE.test('a@b.com')).toBe(false)
    expect(USERNAME_RE.test('abebe k')).toBe(false)
    expect(USERNAME_RE.test('ab')).toBe(false)
  })
})
