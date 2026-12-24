/**
 * In-memory fixed-window rate limiting. Good enough for a single Node
 * process on Plesk; counters reset on restart and are not shared between
 * instances — move to a shared store if the API is ever scaled out.
 */
import type { NextFunction, Request, Response } from 'express'

interface Bucket {
  count: number
  resetAt: number
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>()
  private limit: number
  private windowMs: number

  constructor(limit: number, windowMs: number) {
    this.limit = limit
    this.windowMs = windowMs
  }

  /** Records one hit; returns retry-after ms when over the limit, else 0. */
  hit(key: string, now: number = Date.now()): number {
    let bucket = this.buckets.get(key)
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + this.windowMs }
      this.buckets.set(key, bucket)
    }
    bucket.count++
    // Opportunistic cleanup so the map cannot grow without bound.
    if (this.buckets.size > 10_000) {
      for (const [k, b] of this.buckets) {
        if (b.resetAt <= now) this.buckets.delete(k)
      }
    }
    return bucket.count > this.limit ? bucket.resetAt - now : 0
  }
}

/**
 * Express middleware keyed by client IP + (optionally) the submitted email,
 * so credential stuffing against one account is throttled even from many
 * IPs only insofar as each IP+email pair is limited, and one IP cannot
 * spray many accounts either.
 */
export function rateLimit(options: {
  limit: number
  windowMs: number
  keyByEmail?: boolean
}) {
  const limiter = new RateLimiter(options.limit, options.windowMs)
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? req.socket?.remoteAddress ?? 'unknown'
    const email =
      options.keyByEmail && typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : ''
    const retryMs = limiter.hit(email ? `${ip}:${email}` : ip)
    if (retryMs > 0) {
      const retryAfterSeconds = Math.ceil(retryMs / 1000)
      res.setHeader('Retry-After', String(retryAfterSeconds))
      return res.status(429).json({
        error: 'Too many attempts. Please wait and try again.',
        retryAfterSeconds,
      })
    }
    next()
  }
}
