/**
 * Separate role portals. The ACTIVE role (profiles.role, first in the
 * auth store) decides which portal you are in — nav, mobile bar, More
 * sheet and dashboard show ONLY that portal, never a union of every
 * held role stacked together. Switching role switches portal.
 */
export interface Portal {
  role: string
  label: string
  emoji: string
  tagline: string
  home: string
  /** Tailwind classes for the portal banner/badge. */
  banner: string
  badge: string
  quickLinks: { label: string; url: string; emoji: string }[]
}

export const PORTALS: Record<string, Portal> = {
  teacher: {
    role: 'teacher',
    label: 'Teacher Portal',
    emoji: '👩‍🏫',
    tagline: 'Requests, course ads, lessons and verification.',
    home: '/dashboard',
    banner: 'from-violet-600 to-purple-500 text-white',
    badge: 'bg-violet-600 text-white',
    quickLinks: [
      { label: 'Requests', url: '/requests', emoji: '📥' },
      { label: 'My ads', url: '/ads', emoji: '📣' },
      { label: 'Verification', url: '/teacher-verification', emoji: '✅' },
      { label: 'My Lessons', url: '/my-lessons', emoji: '🎓' },
      { label: 'Earnings', url: '/earnings', emoji: '💰' },
    ],
  },
  learner: {
    role: 'learner',
    label: 'Student Portal',
    emoji: '🎒',
    tagline: 'Find teachers, book lessons, track progress.',
    home: '/dashboard',
    banner: 'from-emerald-600 to-teal-500 text-white',
    badge: 'bg-emerald-600 text-white',
    quickLinks: [
      { label: 'Find teachers', url: '/teachers', emoji: '🔍' },
      { label: 'Course ads', url: '/ads', emoji: '📣' },
      { label: 'Bookings', url: '/bookings', emoji: '📅' },
      { label: 'My Lessons', url: '/my-lessons', emoji: '🎓' },
      { label: 'Progress', url: '/progress', emoji: '📈' },
    ],
  },
  parent: {
    role: 'parent',
    label: 'Parent Portal',
    emoji: '👨‍👩‍👧',
    tagline: 'Your children, their teachers, lessons and payments.',
    home: '/dashboard',
    banner: 'from-sky-600 to-cyan-500 text-white',
    badge: 'bg-sky-600 text-white',
    quickLinks: [
      { label: 'Children', url: '/children', emoji: '👧' },
      { label: 'Find teachers', url: '/teachers', emoji: '🔍' },
      { label: 'Bookings', url: '/bookings', emoji: '📅' },
      { label: 'Payments', url: '/payments', emoji: '💳' },
      { label: 'Attendance', url: '/attendance', emoji: '📍' },
    ],
  },
  admin: {
    role: 'admin',
    label: 'Admin Portal',
    emoji: '🛡️',
    tagline: 'Verify teachers, approve payments, run Abqi.',
    home: '/admin',
    banner: 'from-slate-800 to-slate-600 text-white',
    badge: 'bg-slate-800 text-white',
    quickLinks: [
      { label: 'Overview', url: '/admin', emoji: '📊' },
      { label: 'Teachers', url: '/admin/teachers', emoji: '✅' },
      { label: 'Payments', url: '/admin/payments', emoji: '💳' },
      { label: 'Bookings', url: '/admin/bookings', emoji: '📅' },
      { label: 'Telegram bot', url: '/admin/telegram', emoji: '🤖' },
    ],
  },
}

export function normalizeRole(role?: string | null): string {
  if (!role || role === 'user') return 'learner'
  return role
}

/** Owner uses the Admin portal (owner is fixed, cannot switch away). */
export function portalForRole(role?: string | null): Portal {
  const r = normalizeRole(role)
  return PORTALS[r === 'owner' ? 'admin' : r] ?? PORTALS.learner
}

/**
 * Is a nav group/item part of the active portal? No roles = shared
 * (Workspace). Owner sees the Admin portal only — not every portal
 * stacked — plus owner-only items.
 */
export function inActivePortal(
  activeRole: string | undefined,
  roles?: readonly string[]
): boolean {
  if (!roles || roles.length === 0) return true
  const active = normalizeRole(activeRole)
  if (active === 'owner')
    return roles.includes('owner') || roles.includes('admin')
  return roles.includes(active)
}
