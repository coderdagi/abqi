import { Router } from 'express'
import { compare } from 'bcryptjs'
import { getDb } from '../db'
import {
  clearSessionCookie,
  readSession,
  setSessionCookie,
  signSession,
} from '../auth'

const router = Router()

/** POST /api/auth/login — validates against the users table (bcrypt). */
router.post('/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : ''
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' })
  }

  const { rows } = await getDb().query(
    'SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1',
    [email],
  )
  const user = rows[0]
  if (!user) return res.status(401).json({ error: 'Unknown account' })

  const valid = await compare(password, user.password_hash)
  if (!valid) return res.status(401).json({ error: 'Incorrect password' })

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
