/**
 * Unit tests for the pure auth helpers — no database, network or installed
 * dependencies needed:
 *
 *   pnpm --dir server test
 *   (node --experimental-strip-types --test test/*.test.mjs)
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  attemptsExhausted,
  codeExpiry,
  codeMatches,
  generateCode,
  hashCode,
  isCodeExpired,
  isCodeFormat,
  isSignupRole,
  isValidEmail,
  normalizeEmail,
  passwordError,
  resendWaitMs,
  roleAllowed,
} from '../src/auth-codes.ts'
import { RateLimiter } from '../src/rate-limit.ts'

const SECRET = 'test-secret-that-is-long-enough-for-hmac'

test('generated codes are always 6 digits', () => {
  for (let i = 0; i < 200; i++) {
    assert.match(generateCode(), /^\d{6}$/)
  }
  assert.equal(isCodeFormat('012345'), true)
  assert.equal(isCodeFormat('12345'), false)
  assert.equal(isCodeFormat('1234567'), false)
  assert.equal(isCodeFormat('abcdef'), false)
  assert.equal(isCodeFormat(123456), false)
})

test('codes are stored hashed and only match the right code, email and purpose', () => {
  const hash = hashCode('verify-email', 'User@Example.com ', '123456', SECRET)
  assert.notEqual(hash, '123456')
  assert.match(hash, /^[0-9a-f]{64}$/)
  assert.equal(codeMatches('verify-email', 'user@example.com', '123456', hash, SECRET), true)
  assert.equal(codeMatches('verify-email', 'user@example.com', '654321', hash, SECRET), false)
  assert.equal(codeMatches('verify-email', 'other@example.com', '123456', hash, SECRET), false)
  assert.equal(codeMatches('reset-password', 'user@example.com', '123456', hash, SECRET), false)
  assert.equal(codeMatches('verify-email', 'user@example.com', '123456', hash, 'wrong-secret'), false)
  assert.equal(codeMatches('verify-email', 'user@example.com', '123456', null, SECRET), false)
  assert.equal(codeMatches('verify-email', 'user@example.com', '123456', 'not-hex', SECRET), false)
})

test('codes expire after 60 minutes', () => {
  const issued = new Date('2026-12-24T08:00:00.000Z')
  const expires = codeExpiry(issued)
  assert.equal(expires.getTime() - issued.getTime(), CODE_TTL_MS)
  assert.equal(CODE_TTL_MS, 60 * 60 * 1000)
  assert.equal(isCodeExpired(expires, new Date('2026-12-24T08:59:59.000Z')), false)
  assert.equal(isCodeExpired(expires, new Date('2026-12-24T09:00:00.000Z')), true)
  assert.equal(isCodeExpired(expires.toISOString(), issued), false)
  assert.equal(isCodeExpired(null, issued), true)
  assert.equal(isCodeExpired('not-a-date', issued), true)
})

test('attempt limit and resend cooldown', () => {
  assert.equal(attemptsExhausted(0), false)
  assert.equal(attemptsExhausted(CODE_MAX_ATTEMPTS - 1), false)
  assert.equal(attemptsExhausted(CODE_MAX_ATTEMPTS), true)
  assert.equal(attemptsExhausted(null), false)

  const sent = new Date('2026-12-24T08:00:00.000Z')
  assert.equal(resendWaitMs(sent, new Date('2026-12-24T08:00:30.000Z')), 30_000)
  assert.equal(resendWaitMs(sent, new Date('2026-12-24T08:01:00.000Z')), 0)
  assert.equal(resendWaitMs(null, sent), 0)
})

test('signup role whitelist rejects privileged roles', () => {
  for (const role of ['learner', 'parent', 'teacher']) {
    assert.equal(isSignupRole(role), true, role)
  }
  for (const role of ['admin', 'owner', 'visitor', 'user', '', null, undefined, 42]) {
    assert.equal(isSignupRole(role), false, String(role))
  }
})

test('role guard allows listed roles and owner, rejects others', () => {
  assert.equal(roleAllowed('learner', ['learner', 'parent']), true)
  assert.equal(roleAllowed('parent', ['learner', 'parent']), true)
  assert.equal(roleAllowed('teacher', ['learner', 'parent']), false)
  assert.equal(roleAllowed('admin', ['learner', 'parent']), false)
  assert.equal(roleAllowed('owner', ['learner', 'parent']), true)
  assert.equal(roleAllowed(undefined, ['learner']), false)
  assert.equal(roleAllowed(null, ['learner']), false)
})

test('email and password validation', () => {
  assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com')
  assert.equal(normalizeEmail(undefined), '')
  assert.equal(isValidEmail('user@example.com'), true)
  assert.equal(isValidEmail('not-an-email'), false)
  assert.equal(isValidEmail('a@b'), false)
  assert.equal(passwordError('short'), 'Password must be at least 8 characters')
  assert.equal(passwordError('long-enough-password'), null)
  assert.equal(passwordError('x'.repeat(129)), 'Password must be at most 128 characters')
  assert.notEqual(passwordError(undefined), null)
})

test('rate limiter blocks after the limit and resets after the window', () => {
  const limiter = new RateLimiter(3, 60_000)
  const t0 = 1_000_000
  assert.equal(limiter.hit('ip:a@example.com', t0), 0)
  assert.equal(limiter.hit('ip:a@example.com', t0 + 1000), 0)
  assert.equal(limiter.hit('ip:a@example.com', t0 + 2000), 0)
  assert.ok(limiter.hit('ip:a@example.com', t0 + 3000) > 0)
  // A different key is unaffected.
  assert.equal(limiter.hit('ip:b@example.com', t0 + 3000), 0)
  // After the window the same key is allowed again.
  assert.equal(limiter.hit('ip:a@example.com', t0 + 60_001), 0)
})
