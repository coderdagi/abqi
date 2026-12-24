/**
 * Pure helpers for email verification / password-reset codes and signup
 * role validation. No database, network or framework imports, so these are
 * unit-testable with plain `node --test` (see server/test/).
 *
 * Codes are 6 digits, live 60 minutes, allow at most 5 wrong attempts, and
 * are only ever stored as an HMAC-SHA256 hash keyed by the server secret —
 * the plaintext code exists only in the email and the request that submits
 * it. The hash input binds purpose + email so a code issued for one account
 * or purpose cannot be replayed for another.
 */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

export const CODE_TTL_MS = 60 * 60 * 1000 // 60 minutes
export const CODE_MAX_ATTEMPTS = 5
export const CODE_RESEND_COOLDOWN_MS = 60 * 1000

export type CodePurpose = 'verify-email' | 'reset-password'

/** Roles a public signup may claim. admin/owner are never self-service. */
export const SIGNUP_ROLES = ['learner', 'parent', 'teacher'] as const
export type SignupRole = (typeof SIGNUP_ROLES)[number]

export function isSignupRole(value: unknown): value is SignupRole {
  return (
    typeof value === 'string' &&
    (SIGNUP_ROLES as readonly string[]).includes(value)
  )
}

/** Role guard predicate: owner inherits every role's powers. */
export function roleAllowed(
  role: unknown,
  allowed: readonly string[],
): boolean {
  return typeof role === 'string' && (role === 'owner' || allowed.includes(role))
}

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 255
}

/** Returns an error message, or null when the password is acceptable. */
export function passwordError(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters'
  }
  if (password.length > 128) return 'Password must be at most 128 characters'
  return null
}

export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function isCodeFormat(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value)
}

export function hashCode(
  purpose: CodePurpose,
  email: string,
  code: string,
  secret: string,
): string {
  return createHmac('sha256', secret)
    .update(`${purpose}:${normalizeEmail(email)}:${code}`)
    .digest('hex')
}

export function codeMatches(
  purpose: CodePurpose,
  email: string,
  code: string,
  storedHash: unknown,
  secret: string,
): boolean {
  if (typeof storedHash !== 'string' || !storedHash) return false
  const expected = Buffer.from(hashCode(purpose, email, code, secret), 'hex')
  let actual: Buffer
  try {
    actual = Buffer.from(storedHash, 'hex')
  } catch {
    return false
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export function codeExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + CODE_TTL_MS)
}

/** True when there is no expiry on record or it is in the past. */
export function isCodeExpired(
  expiresAt: unknown,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) return true
  const t =
    expiresAt instanceof Date
      ? expiresAt.getTime()
      : new Date(String(expiresAt)).getTime()
  return !Number.isFinite(t) || t <= now.getTime()
}

export function attemptsExhausted(attempts: unknown): boolean {
  return Number(attempts ?? 0) >= CODE_MAX_ATTEMPTS
}

/** Milliseconds until another code may be sent (0 = allowed now). */
export function resendWaitMs(
  lastSentAt: unknown,
  now: Date = new Date(),
): number {
  if (!lastSentAt) return 0
  const t =
    lastSentAt instanceof Date
      ? lastSentAt.getTime()
      : new Date(String(lastSentAt)).getTime()
  if (!Number.isFinite(t)) return 0
  return Math.max(0, t + CODE_RESEND_COOLDOWN_MS - now.getTime())
}
