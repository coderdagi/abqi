import { randomBytes, randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Request, Response } from 'express'
import { compare, hash } from 'bcryptjs'
import { getDb, type Row } from '../db'
import { config } from '../config'
import {
  clearSessionCookie,
  readSession,
  setSessionCookie,
  signSession,
} from '../auth'
import {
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
  type CodePurpose,
} from '../auth-codes'
import {
  EmailNotConfiguredError,
  sendPasswordResetCode,
  sendVerificationCode,
} from '../email'
import { rateLimit } from '../rate-limit'

/**
 * Account lifecycle:
 *   POST /api/auth/signup          create unverified account, email 6-digit code
 *   POST /api/auth/verify-email    submit code (60 min, 5 attempts) → session
 *   POST /api/auth/resend-code     send a fresh verification code
 *   POST /api/auth/login           bcrypt check → JWT httpOnly cookie
 *   POST /api/auth/logout          clear cookie
 *   GET  /api/auth/me              session user from the database, or null
 *   POST /api/auth/forgot-password email a password-reset code (generic reply)
 *   POST /api/auth/reset-password  submit code + new password → session
 *
 * Only learner/parent/teacher may self-register. Codes are stored hashed
 * (HMAC, see auth-codes.ts) and sent through Resend (see email.ts); when
 * email delivery is not configured or fails, the route says so instead of
 * claiming a code was sent.
 */
const router = Router()

const BCRYPT_ROUNDS = 12
// Compared against when the account does not exist, so login timing does
// not reveal whether an email is registered.
const dummyHash = hash(randomBytes(24).toString('base64url'), BCRYPT_ROUNDS)

const signupLimit = rateLimit({ limit: 5, windowMs: 60 * 60 * 1000, keyByEmail: true })
const loginLimit = rateLimit({ limit: 10, windowMs: 15 * 60 * 1000, keyByEmail: true })
const codeLimit = rateLimit({ limit: 10, windowMs: 15 * 60 * 1000, keyByEmail: true })
const sendLimit = rateLimit({ limit: 3, windowMs: 60 * 60 * 1000, keyByEmail: true })

function publicUser(row: Row) {
  return {
    id: row.id as string,
    email: row.email as string,
    name: row.name as string,
    role: row.role as string,
    phone: (row.phone as string | null) ?? null,
    emailVerified: Boolean(row.email_verified_at),
    createdAt: row.created_at ?? null,
  }
}

function startSession(res: Response, row: Row) {
  setSessionCookie(
    res,
    signSession({
      id: row.id as string,
      email: row.email as string,
      role: row.role as string,
      name: row.name as string,
    }),
  )
}

async function findUserByEmail(email: string): Promise<Row | undefined> {
  const { rows } = await getDb().query(
    'SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1',
    [email],
  )
  return rows[0]
}

/** Teacher accounts get a (unverified) directory row once email-verified. */
async function ensureTeacherRow(row: Row): Promise<void> {
  if (row.role !== 'teacher') return
  await getDb().query(
    `INSERT INTO teachers
       (id, user_id, name, subjects, grades, rating, reviews, price_etb, area,
        online, in_person, verified, bio, free_times, recent_reviews)
     VALUES ($1, $2, $3, $4, $5, 0, 0, 0, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT DO NOTHING`,
    [
      `t-${randomUUID()}`,
      row.id,
      row.name,
      '[]',
      null,
      null,
      true,
      false,
      false,
      null,
      '[]',
      '[]',
    ],
  )
}

const CODE_COLUMNS = {
  'verify-email': {
    hash: 'verification_code_hash',
    expires: 'verification_code_expires_at',
    attempts: 'verification_attempts',
    lastSent: 'verification_last_sent_at',
  },
  'reset-password': {
    hash: 'password_reset_code_hash',
    expires: 'password_reset_expires_at',
    attempts: 'password_reset_attempts',
    lastSent: 'password_reset_last_sent_at',
  },
} as const

/**
 * Stores a fresh hashed code for the user and emails the plaintext.
 * Throws EmailNotConfiguredError / EmailSendError (or a network error) when
 * delivery fails; the stored code stays valid and last-sent is cleared so
 * the user can retry immediately.
 */
async function issueCode(user: Row, purpose: CodePurpose): Promise<void> {
  const cols = CODE_COLUMNS[purpose]
  const code = generateCode()
  await getDb().query(
    `UPDATE users
        SET ${cols.hash} = $1, ${cols.expires} = $2, ${cols.attempts} = 0,
            ${cols.lastSent} = now(), updated_at = now()
      WHERE id = $3`,
    [
      hashCode(purpose, user.email, code, config.jwtSecret),
      codeExpiry().toISOString(),
      user.id,
    ],
  )
  try {
    if (purpose === 'verify-email') {
      await sendVerificationCode(user.email, user.name, code)
    } else {
      await sendPasswordResetCode(user.email, user.name, code)
    }
  } catch (err) {
    await getDb()
      .query(`UPDATE users SET ${cols.lastSent} = NULL WHERE id = $1`, [user.id])
      .catch(() => undefined)
    throw err
  }
}

function emailFailure(res: Response, err: unknown) {
  if (err instanceof EmailNotConfiguredError) {
    return res.status(503).json({
      error: 'Email delivery is not configured on the server, so no code was sent.',
    })
  }
  console.error('[auth] code email failed:', err)
  return res.status(502).json({
    error: 'We could not send the email right now. Please try resending the code.',
  })
}

/**
 * Shared code check for verify/reset. On failure it sends the response and
 * returns false; wrong codes count towards the attempt limit.
 */
async function checkCode(
  res: Response,
  user: Row | undefined,
  purpose: CodePurpose,
  email: string,
  code: unknown,
): Promise<boolean> {
  const cols = CODE_COLUMNS[purpose]
  if (!isCodeFormat(code)) {
    res.status(400).json({ error: 'Enter the 6-digit code from your email' })
    return false
  }
  if (!user || !user[cols.hash]) {
    res.status(400).json({ error: 'That code is not valid. Request a new code.' })
    return false
  }
  if (attemptsExhausted(user[cols.attempts])) {
    res.status(429).json({
      error: 'Too many incorrect attempts. Request a new code.',
    })
    return false
  }
  if (isCodeExpired(user[cols.expires])) {
    res.status(400).json({ error: 'That code has expired. Request a new code.' })
    return false
  }
  if (!codeMatches(purpose, email, code, user[cols.hash], config.jwtSecret)) {
    await getDb().query(
      `UPDATE users SET ${cols.attempts} = ${cols.attempts} + 1 WHERE id = $1`,
      [user.id],
    )
    res.status(400).json({ error: 'That code is not correct' })
    return false
  }
  return true
}

function cooldownResponse(res: Response, waitMs: number) {
  const retryAfterSeconds = Math.ceil(waitMs / 1000)
  res.setHeader('Retry-After', String(retryAfterSeconds))
  return res.status(429).json({
    error: 'A code was sent recently. Please wait before requesting another.',
    retryAfterSeconds,
  })
}

/** POST /api/auth/signup — { name, email, password, role?, phone? } */
router.post('/signup', signupLimit, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
  const email = normalizeEmail(req.body?.email)
  const password = req.body?.password
  const role = req.body?.role === undefined ? 'learner' : req.body.role
  const phone =
    typeof req.body?.phone === 'string' && req.body.phone.trim()
      ? req.body.phone.trim().slice(0, 32)
      : null

  if (!name || name.length > 100) {
    return res.status(400).json({ error: 'Your name is required' })
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  const pwError = passwordError(password)
  if (pwError) return res.status(400).json({ error: pwError })
  if (!isSignupRole(role)) {
    return res.status(400).json({
      error: 'Role must be one of: learner, parent, teacher',
    })
  }

  const existing = await findUserByEmail(email)
  if (existing?.email_verified_at) {
    return res.status(409).json({
      error: 'An account with this email already exists. Sign in instead.',
    })
  }
  if (existing) {
    // Unverified account: never overwrite its password/name/role from an
    // unauthenticated request — just send a fresh code to the mailbox.
    const wait = resendWaitMs(existing.verification_last_sent_at)
    if (wait > 0) return cooldownResponse(res, wait)
    try {
      await issueCode(existing, 'verify-email')
    } catch (err) {
      return emailFailure(res, err)
    }
    return res.status(202).json({
      ok: true,
      email,
      emailVerificationRequired: true,
      message: 'This email is registered but not verified yet. We sent a new verification code.',
    })
  }

  const id = `u-${randomUUID()}`
  const { rows } = await getDb().query(
    `INSERT INTO users (id, email, password_hash, name, role, status, phone)
     VALUES ($1, $2, $3, $4, $5, 'active', $6)
     ON CONFLICT DO NOTHING
     RETURNING *`,
    [id, email, await hash(password, BCRYPT_ROUNDS), name, role, phone],
  )
  const user = rows[0] ?? (await findUserByEmail(email))
  if (!user) {
    return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' })
  }
  await getDb().query(
    `INSERT INTO profiles (user_id, display_name) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [user.id, name],
  )
  try {
    await issueCode(user, 'verify-email')
  } catch (err) {
    // The account exists but is unverified; the client can resend the code.
    return emailFailure(res, err)
  }
  res.status(201).json({
    ok: true,
    email,
    role,
    emailVerificationRequired: true,
    message: 'Account created. Enter the 6-digit code we emailed you to verify your address.',
  })
})

/** POST /api/auth/verify-email — { email, code } → session cookie + user */
async function verifyEmail(req: Request, res: Response) {
  const email = normalizeEmail(req.body?.email)
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  const user = await findUserByEmail(email)
  if (user?.email_verified_at) {
    return res.status(409).json({ error: 'This email is already verified. Sign in.' })
  }
  if (!(await checkCode(res, user, 'verify-email', email, req.body?.code))) return
  await getDb().query(
    `UPDATE users
        SET email_verified_at = now(), verification_code_hash = NULL,
            verification_code_expires_at = NULL, verification_attempts = 0,
            updated_at = now()
      WHERE id = $1`,
    [user!.id],
  )
  const verified = await findUserByEmail(email)
  await ensureTeacherRow(verified!)
  startSession(res, verified!)
  res.json({ ok: true, user: publicUser(verified!) })
}
router.post('/verify-email', codeLimit, verifyEmail)
router.post('/verify', codeLimit, verifyEmail)

/** POST /api/auth/resend-code — { email } */
async function resendCode(req: Request, res: Response) {
  const email = normalizeEmail(req.body?.email)
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  const user = await findUserByEmail(email)
  if (!user || user.email_verified_at) {
    // Generic reply: do not reveal whether the account exists.
    return res.json({
      ok: true,
      message: 'If an unverified account exists for this email, a new code is on its way.',
    })
  }
  const wait = resendWaitMs(user.verification_last_sent_at)
  if (wait > 0) return cooldownResponse(res, wait)
  try {
    await issueCode(user, 'verify-email')
  } catch (err) {
    return emailFailure(res, err)
  }
  res.json({ ok: true, message: 'A new verification code is on its way.' })
}
router.post('/resend-code', sendLimit, resendCode)
router.post('/resend-verification', sendLimit, resendCode)
router.post('/resend', sendLimit, resendCode)

/** POST /api/auth/login — { email, password } → session cookie + user */
router.post('/login', loginLimit, async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' })
  }
  const user = await findUserByEmail(email)
  const valid = await compare(password, user?.password_hash ?? (await dummyHash))
  if (!user || !valid) {
    return res.status(401).json({ error: 'Email or password is incorrect' })
  }
  if (!user.email_verified_at) {
    return res.status(403).json({
      error: 'Verify your email address first — enter the code we sent you, or request a new one.',
      code: 'EMAIL_NOT_VERIFIED',
      email,
    })
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account is not active. Contact Abqi support.' })
  }
  startSession(res, user)
  res.json({ user: publicUser(user) })
})

/** GET /api/auth/me — current session user (from DB), or null when signed out. */
router.get('/me', async (req, res) => {
  const session = readSession(req)
  if (!session) return res.json({ user: null })
  const user = session.id
    ? (await getDb().query('SELECT * FROM users WHERE id = $1 LIMIT 1', [session.id])).rows[0]
    : await findUserByEmail(normalizeEmail(session.email))
  if (!user || user.status !== 'active' || !user.email_verified_at) {
    clearSessionCookie(res)
    return res.json({ user: null })
  }
  res.json({ user: publicUser(user) })
})

/** POST /api/auth/logout */
router.post('/logout', (_req, res) => {
  clearSessionCookie(res)
  res.json({ ok: true })
})

/** POST /api/auth/forgot-password — { email }; always a generic reply. */
async function forgotPassword(req: Request, res: Response) {
  const email = normalizeEmail(req.body?.email)
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  const user = await findUserByEmail(email)
  if (user && resendWaitMs(user.password_reset_last_sent_at) === 0) {
    try {
      await issueCode(user, 'reset-password')
    } catch (err) {
      // Logged server-side; the reply stays generic either way.
      console.error('[auth] password-reset email failed:', err)
    }
  }
  res.json({
    ok: true,
    message: 'If an account exists for this email, a password reset code is on its way.',
  })
}
router.post('/forgot-password', sendLimit, forgotPassword)
router.post('/forgot', sendLimit, forgotPassword)

/** POST /api/auth/reset-password — { email, code, newPassword } → session */
async function resetPassword(req: Request, res: Response) {
  const email = normalizeEmail(req.body?.email)
  const newPassword = req.body?.newPassword ?? req.body?.password
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  const pwError = passwordError(newPassword)
  if (pwError) return res.status(400).json({ error: pwError })
  const user = await findUserByEmail(email)
  if (!(await checkCode(res, user, 'reset-password', email, req.body?.code))) return
  await getDb().query(
    `UPDATE users
        SET password_hash = $1, password_reset_code_hash = NULL,
            password_reset_expires_at = NULL, password_reset_attempts = 0,
            email_verified_at = COALESCE(email_verified_at, now()),
            verification_code_hash = NULL, verification_code_expires_at = NULL,
            verification_attempts = 0, updated_at = now()
      WHERE id = $2`,
    [await hash(newPassword, BCRYPT_ROUNDS), user!.id],
  )
  const updated = await findUserByEmail(email)
  await ensureTeacherRow(updated!)
  startSession(res, updated!)
  res.json({ ok: true, user: publicUser(updated!) })
}
router.post('/reset-password', codeLimit, resetPassword)
router.post('/reset', codeLimit, resetPassword)

export default router
