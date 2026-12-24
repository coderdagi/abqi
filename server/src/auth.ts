import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from './config'
import { roleAllowed } from './auth-codes'

export interface SessionUser {
  /** users.id — absent only in session tokens issued before ids were added. */
  id?: string
  email: string
  role: string
  name: string
}

const COOKIE_NAME = 'abqi_session'

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser
    }
  }
}

export function signSession(user: SessionUser): string {
  // Only sign our own claims: a decoded session passed back in also carries
  // `exp`/`iat`, which jsonwebtoken rejects when combined with expiresIn.
  const { id, email, role, name } = user
  return jwt.sign({ id, email, role, name }, config.jwtSecret, { expiresIn: '7d' })
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    // Production must be served over HTTPS; the session cookie is Secure there.
    secure: config.isProduction,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
  })
}

export function readSession(req: Request): SessionUser | null {
  const header = req.headers.cookie
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() !== COOKIE_NAME) continue
    try {
      return jwt.verify(part.slice(idx + 1).trim(), config.jwtSecret) as SessionUser
    } catch {
      return null
    }
  }
  return null
}

/**
 * Attached to every /api route — no-op unless REQUIRE_AUTH=true.
 * The session is still read (when present) so handlers can know who is acting
 * even in preview mode.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = readSession(req)
  if (user) req.user = user
  if (!config.requireAuth) return next()
  if (!user) return res.status(401).json({ error: 'Sign in required' })
  next()
}

/** Admin/owner only (active only when REQUIRE_AUTH=true). */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = readSession(req)
  if (user) req.user = user
  if (!config.requireAuth) return next()
  if (!user) return res.status(401).json({ error: 'Sign in required' })
  if (user.role !== 'admin' && user.role !== 'owner') {
    return res.status(403).json({ error: 'Admin or owner role required' })
  }
  next()
}

/**
 * Teacher/admin/owner only (no-op in preview mode).
 * Owner inherits every role's powers, so owner is always allowed.
 */
export function requireStaff(req: Request, res: Response, next: NextFunction) {
  const user = readSession(req)
  if (user) req.user = user
  if (!config.requireAuth) return next()
  if (!user) return res.status(401).json({ error: 'Sign in required' })
  if (
    user.role !== 'teacher' &&
    user.role !== 'admin' &&
    user.role !== 'owner'
  ) {
    return res
      .status(403)
      .json({ error: 'Teacher, admin or owner role required' })
  }
  next()
}

/**
 * Role guard factory. Unlike requireAuth/requireAdmin/requireStaff above,
 * this always enforces a session — used by endpoints (e.g. creating a
 * booking) that must never run anonymously, even in preview mode.
 * Owner is always allowed (see roleAllowed).
 */
export function requireRoles(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = readSession(req)
    if (!user) return res.status(401).json({ error: 'Sign in required' })
    req.user = user
    if (!roleAllowed(user.role, roles)) {
      return res
        .status(403)
        .json({ error: `This action requires one of these roles: ${roles.join(', ')}` })
    }
    next()
  }
}
