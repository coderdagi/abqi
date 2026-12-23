import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  allowedBookingTransitions,
  canAccessBooking,
  canAccessChild,
  createRateLimiter,
  isInlineSafeKind,
  isOriginAllowed,
  parseCorsOrigins,
  sniffKind,
  uploadMatchesKind,
} from './security'

describe('CORS allowlist', () => {
  it('only reflects allowlisted origins', () => {
    const allowlist = parseCorsOrigins('https://abqi.org.et, https://www.abqi.org.et/')
    assert.equal(isOriginAllowed('https://abqi.org.et', allowlist), true)
    assert.equal(isOriginAllowed('https://evil.example', allowlist), false)
    assert.equal(isOriginAllowed(undefined, allowlist), true)
    assert.equal(isOriginAllowed('https://abqi.org.et', []), false)
  })
})

describe('login rate limiter', () => {
  it('blocks after the limit within the window', () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000 })
    assert.equal(limiter.check('k', 0), true)
    assert.equal(limiter.check('k', 1), true)
    assert.equal(limiter.check('k', 2), true)
    assert.equal(limiter.check('k', 3), false)
    assert.equal(limiter.check('k', 2000), true)
    limiter.reset('k')
    assert.equal(limiter.check('k', 2001), true)
  })
})

describe('ownership predicates', () => {
  it('booking access is parent/teacher/admin only', () => {
    const booking = {
      parentEmail: 'parent@example.et',
      teacherUserEmail: 'teacher@example.et',
      teacherName: 'Teacher One',
    }
    assert.equal(
      canAccessBooking({ email: 'parent@example.et', role: 'parent' }, booking),
      true,
    )
    assert.equal(
      canAccessBooking({ email: 'teacher@example.et', role: 'teacher' }, booking),
      true,
    )
    assert.equal(
      canAccessBooking({ email: 'stranger@example.et', role: 'parent' }, booking),
      false,
    )
    assert.equal(
      canAccessBooking({ email: 'admin@example.et', role: 'admin' }, booking),
      true,
    )
    assert.equal(canAccessBooking(undefined, booking), false)
  })

  it('child access is parent/admin only', () => {
    assert.equal(
      canAccessChild({ email: 'p@example.et', role: 'parent' }, { parentId: 'u1' }, 'u1'),
      true,
    )
    assert.equal(
      canAccessChild({ email: 'p@example.et', role: 'parent' }, { parentId: 'u2' }, 'u1'),
      false,
    )
  })

  it('status transitions are actor-scoped', () => {
    assert.deepEqual(
      allowedBookingTransitions({ email: 'p', role: 'parent' }, true, false, 'requested'),
      ['cancelled'],
    )
    assert.deepEqual(
      allowedBookingTransitions({ email: 't', role: 'teacher' }, false, true, 'requested'),
      ['accepted', 'declined'],
    )
    assert.deepEqual(
      allowedBookingTransitions({ email: 'x', role: 'learner' }, false, false, 'requested'),
      [],
    )
  })
})

describe('upload sniffing', () => {
  it('matches magic bytes and rejects disguised content', () => {
    const pdf = Buffer.from('%PDF-1.7 rest')
    assert.equal(sniffKind(pdf), 'pdf')
    assert.equal(uploadMatchesKind(pdf, 'pdf'), true)
    assert.equal(uploadMatchesKind(pdf, 'png'), false)
    const html = Buffer.from('<html><script>alert(1)</script>')
    assert.equal(uploadMatchesKind(html, 'txt'), false)
    assert.equal(uploadMatchesKind(Buffer.from('plain notes'), 'txt'), true)
    assert.equal(isInlineSafeKind('pdf'), true)
    assert.equal(isInlineSafeKind('txt'), false)
    assert.equal(isInlineSafeKind('zip'), false)
  })
})
