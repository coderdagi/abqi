import { Router } from 'express'
import { compare, hash } from 'bcryptjs'
import { getDb } from '../db'
import {
  clearSessionCookie,
  readSession,
  setSessionCookie,
  signSession,
} from '../auth'
import { createRateLimiter } from '../security'

const router = Router()

// Quarantine-grade login throttling: 10 attempts / 15 min per IP+email.
const loginLimiter = createRateLimiter({ limit: 10, windowMs: 15 * 60 * 1000 })

let dummyHashPromise: Promise<string> | null = null
function dummyHash(): Promise<string> {
  dummyHashPromise ??= hash('not-a-real-password', 10)
  return dummyHashPromise
}

/** POST /api/auth/login — generic errors, suspended accounts rejected. */
router.post('/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : ''
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' })
  }
  const key = `${req.ip ?? 'unknown'}:${email.toLowerCase()}`
  if (!loginLimiter.check(key)) {
    return res
      .status(429)
      .json({ error: 'Too many sign-in attempts. Try again later.' })
  }

  const { rows } = await getDb().query(
    'SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1',
    [email],
  )
  const user = rows[0]
  // Always run a bcrypt compare (dummy hash for unknown accounts) and
  // return one generic error so accounts cannot be enumerated.
  const valid = await compare(password, user?.password_hash ?? (await dummyHash()))
  if (!user || !valid || user.status !== 'active') {
    return res.status(401).json({ error: 'Invalid email or password' })
  }
  loginLimiter.reset(key)

  const session = {
    email: user.email as string,
    role: user.role as string,
    name: user.name as string,
  }
  setSessionCookie(res, signSession(session))
  res.json({ user: session })
})

/** GET /api/auth/me — current session (null when signed out). */
router.get('/me', (req, res) => {
  res.json({ user: readSession(req) })
})

/** POST /api/auth/logout */
router.post('/logout', (_req, res) => {
  clearSessionCookie(res)
  res.json({ ok: true })
})

export default router
