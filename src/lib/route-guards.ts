/**
 * Per-route role guards (Phase 3, P1-15) — pure logic, unit-tested.
 *
 * The authenticated layout enforces this map on every navigation, mirroring
 * `permissions.ts`. Public routes (landing, /discover, /t/$slug, /terms,
 * /privacy, auth pages) never pass through here. Anything not listed is
 * open to every signed-in role; RLS remains the real data boundary — these
 * guards only stop a role opening a screen that is not theirs.
 */
import { hasAnyRole, type Role } from './permissions'

/** Path prefix → roles allowed. Longest matching prefix wins. */
export const ROUTE_ROLE_REQUIREMENTS: ReadonlyArray<{
  prefix: string
  roles: readonly Role[]
}> = [
  { prefix: '/admin', roles: ['admin', 'owner'] },
  { prefix: '/users', roles: ['admin', 'owner'] },
  { prefix: '/earnings', roles: ['teacher', 'admin', 'owner'] },
  { prefix: '/requests', roles: ['teacher', 'admin', 'owner'] },
  { prefix: '/children', roles: ['parent', 'admin', 'owner'] },
  { prefix: '/attendance', roles: ['teacher', 'parent', 'admin', 'owner'] },
  { prefix: '/onboarding', roles: ['teacher', 'admin', 'owner'] },
]

/**
 * Starter-template leftovers with fabricated data. They cannot be deleted
 * through the snapshot-push flow yet, so they are hidden from navigation,
 * bannered as demo, and blocked outside demo mode (owner excepted, so the
 * screens can still be inspected before deletion). Follow-up: delete the
 * route + feature folders in a normal git PR.
 */
export const DEMO_ROUTE_PREFIXES = ['/tasks', '/apps', '/chats'] as const

export function isDemoRoute(pathname: string): boolean {
  return DEMO_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

export const PUBLIC_PATHS = [
  '/',
  '/discover',
  '/terms',
  '/privacy',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/otp',
] as const

export function isPublicPath(pathname: string): boolean {
  if (pathname.startsWith('/t/')) return true
  return (PUBLIC_PATHS as readonly string[]).includes(pathname)
}

export function requiredRolesForPath(
  pathname: string
): readonly Role[] | null {
  let best: { prefix: string; roles: readonly Role[] } | null = null
  for (const entry of ROUTE_ROLE_REQUIREMENTS) {
    if (
      pathname === entry.prefix ||
      pathname.startsWith(`${entry.prefix}/`)
    ) {
      if (!best || entry.prefix.length > best.prefix.length) best = entry
    }
  }
  return best?.roles ?? null
}

export function canAccessRoute(
  role: string | null | undefined,
  pathname: string,
  demoMode: boolean
): boolean {
  if (isPublicPath(pathname)) return true
  if (isDemoRoute(pathname)) return demoMode || role === 'owner'
  const roles = requiredRolesForPath(pathname)
  if (!roles) return Boolean(role)
  return hasAnyRole(role, roles)
}
