/**
 * Quarantine-hardening helpers for the Express API (Phase 4).
 *
 * server/ is NOT production (production is Vercel + Supabase). These
 * helpers close the cheapest remaining holes if someone runs it anyway:
 * CORS allowlist, login rate limiting, ownership predicates and upload
 * content sniffing. They are pure/unit-testable without a database.
 */

export function parseCorsOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

/**
 * Origin check for credentialed CORS. No Origin header (curl, same-origin
 * navigation) is allowed; a browser Origin must be on the allowlist.
 * An empty allowlist means: reflect nothing (deny cross-origin browsers).
 */
export function isOriginAllowed(
  origin: string | undefined,
  allowlist: string[],
): boolean {
  if (!origin) return true
  return allowlist.includes(origin.replace(/\/+$/, ''))
}

export interface RateLimiter {
  /** Returns true when the attempt may proceed. */
  check: (key: string, now?: number) => boolean
  reset: (key: string) => void
}

/** Fixed-window in-memory limiter (per process; quarantine-grade only). */
export function createRateLimiter(options: {
  limit: number
  windowMs: number
}): RateLimiter {
  const hits = new Map<string, { count: number; windowStart: number }>()
  return {
    check(key, now = Date.now()) {
      const entry = hits.get(key)
      if (!entry || now - entry.windowStart >= options.windowMs) {
        hits.set(key, { count: 1, windowStart: now })
        return true
      }
      entry.count += 1
      return entry.count <= options.limit
    },
    reset(key) {
      hits.delete(key)
    },
  }
}

export interface Actor {
  email: string
  role: string
}

export function isAdminActor(actor: Actor | undefined): boolean {
  return actor?.role === 'admin' || actor?.role === 'owner'
}

export function isStaffActor(actor: Actor | undefined): boolean {
  return (
    actor?.role === 'teacher' ||
    actor?.role === 'admin' ||
    actor?.role === 'owner'
  )
}

/**
 * Booking ownership: the parent who owns the child, the assigned teacher
 * (matched by teacher user id or directory name), or admin/owner.
 * In preview mode (no actor, REQUIRE_AUTH off) the caller decides.
 */
export function canAccessBooking(
  actor: Actor | undefined,
  booking: {
    parentEmail?: string | null
    teacherUserEmail?: string | null
    teacherName?: string | null
  },
  actorName?: string,
): boolean {
  if (!actor) return false
  if (isAdminActor(actor)) return true
  if (booking.parentEmail && booking.parentEmail === actor.email) return true
  if (booking.teacherUserEmail && booking.teacherUserEmail === actor.email) {
    return true
  }
  if (
    actor.role === 'teacher' &&
    actorName &&
    booking.teacherName &&
    booking.teacherName === actorName
  ) {
    return true
  }
  return false
}

export function canAccessChild(
  actor: Actor | undefined,
  child: { parentId?: string | null },
  actorUserId?: string | null,
): boolean {
  if (!actor) return false
  if (isAdminActor(actor)) return true
  return Boolean(
    actorUserId && child.parentId && child.parentId === actorUserId,
  )
}

/** Booking status transitions by actor class (mirrors Supabase guard). */
export function allowedBookingTransitions(
  actor: Actor | undefined,
  isParent: boolean,
  isTeacher: boolean,
  from: string,
): string[] {
  if (isAdminActor(actor)) {
    switch (from) {
      case 'requested':
        return ['accepted', 'declined', 'cancelled']
      case 'accepted':
        return ['awaiting_verification', 'declined', 'cancelled']
      case 'awaiting_verification':
        return ['confirmed', 'accepted', 'cancelled']
      case 'confirmed':
        return ['completed', 'cancelled', 'refunded']
      case 'completed':
        return ['refunded']
      default:
        return []
    }
  }
  if (isParent) {
    switch (from) {
      case 'requested':
        return ['cancelled']
      case 'accepted':
        return ['awaiting_verification', 'cancelled']
      case 'awaiting_verification':
      case 'confirmed':
        return ['cancelled']
      default:
        return []
    }
  }
  if (isTeacher) {
    switch (from) {
      case 'requested':
        return ['accepted', 'declined']
      case 'accepted':
        return ['declined']
      case 'confirmed':
        return ['completed']
      default:
        return []
    }
  }
  return []
}

const MAGIC: { kind: string; test: (b: Buffer) => boolean }[] = [
  {
    kind: 'pdf',
    test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  },
  {
    kind: 'png',
    test: (b) =>
      b.length > 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47,
  },
  {
    kind: 'jpg',
    test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    kind: 'gif',
    test: (b) => b.subarray(0, 4).toString('latin1') === 'GIF8',
  },
  {
    kind: 'webp',
    test: (b) =>
      b.subarray(0, 4).toString('latin1') === 'RIFF' &&
      b.subarray(8, 12).toString('latin1') === 'WEBP',
  },
  {
    kind: 'zip',
    test: (b) =>
      b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04,
  },
]

/** Sniffed kind from magic bytes, or null when unrecognized. */
export function sniffKind(buffer: Buffer): string | null {
  for (const entry of MAGIC) {
    if (entry.test(buffer)) return entry.kind
  }
  return null
}

/**
 * Upload acceptance: the declared kind must match magic bytes for binary
 * formats; office documents are ZIP containers; plain text must not look
 * like HTML/script. Anything else is rejected rather than trusted.
 */
export function uploadMatchesKind(buffer: Buffer, declaredKind: string): boolean {
  const sniffed = sniffKind(buffer)
  if (['pdf', 'png', 'jpg', 'gif', 'webp'].includes(declaredKind)) {
    return sniffed === declaredKind
  }
  if (['docx', 'pptx', 'xlsx', 'zip'].includes(declaredKind)) {
    return sniffed === 'zip'
  }
  if (declaredKind === 'txt') {
    const head = buffer.subarray(0, 512).toString('utf8').trimStart()
    return !/^<(!doctype|html|script)/i.test(head)
  }
  // Legacy office formats (doc/ppt/xls) use OLE2 compound files.
  if (['doc', 'ppt', 'xls'].includes(declaredKind)) {
    return (
      buffer.length > 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0
    )
  }
  return false
}

/** Kinds safe to serve inline; everything else is an attachment. */
export function isInlineSafeKind(kind: string): boolean {
  return ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif'].includes(kind)
}
