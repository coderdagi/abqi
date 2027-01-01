import {
  BadgeCheck, BookOpen, CalendarDays, GraduationCap, Inbox, LayoutDashboard,
  Megaphone, Search, ShieldCheck, TrendingUp, Users, Video, Wallet,
  type LucideIcon,
} from 'lucide-react'

/**
 * Separate role portals. The ACTIVE role decides which portal you are
 * in — nav, mobile bar, More sheet and dashboard show ONLY that portal.
 * Design: flat surfaces, muted brand colour, Lucide icons. No gradients,
 * no emoji.
 */
export interface Portal {
  role: string
  label: string
  icon: LucideIcon
  tagline: string
  home: string
  quickLinks: { label: string; url: string; icon: LucideIcon }[]
}

export const PORTALS: Record<string, Portal> = {
  teacher: {
    role: 'teacher', label: 'Teacher Portal', icon: GraduationCap,
    tagline: 'Requests, course ads, lessons and verification.', home: '/dashboard',
    quickLinks: [
      { label: 'Requests', url: '/requests', icon: Inbox },
      { label: 'My ads', url: '/ads', icon: Megaphone },
      { label: 'Courses', url: '/courses', icon: GraduationCap },
      { label: 'Verification', url: '/teacher-verification', icon: BadgeCheck },
      { label: 'My Lessons', url: '/my-lessons', icon: Video },
      { label: 'Earnings', url: '/earnings', icon: Wallet },
    ],
  },
  learner: {
    role: 'learner', label: 'Student Portal', icon: BookOpen,
    tagline: 'Find teachers, book lessons, track progress.', home: '/dashboard',
    quickLinks: [
      { label: 'Find teachers', url: '/teachers', icon: Search },
      { label: 'Course ads', url: '/ads', icon: Megaphone },
      { label: 'Courses', url: '/courses', icon: GraduationCap },
      { label: 'Bookings', url: '/bookings', icon: CalendarDays },
      { label: 'My Lessons', url: '/my-lessons', icon: Video },
      { label: 'Progress', url: '/progress', icon: TrendingUp },
    ],
  },
  parent: {
    role: 'parent', label: 'Parent Portal', icon: Users,
    tagline: 'Your children, their teachers, lessons and payments.', home: '/dashboard',
    quickLinks: [
      { label: 'Children', url: '/children', icon: Users },
      { label: 'Find teachers', url: '/teachers', icon: Search },
      { label: 'Bookings', url: '/bookings', icon: CalendarDays },
      { label: 'Payments', url: '/payments', icon: Wallet },
      { label: 'Attendance', url: '/attendance', icon: BadgeCheck },
    ],
  },
  admin: {
    role: 'admin', label: 'Admin Portal', icon: ShieldCheck,
    tagline: 'Verify teachers, approve payments, run Abqi.', home: '/admin',
    quickLinks: [
      { label: 'Overview', url: '/admin', icon: LayoutDashboard },
      { label: 'Teachers', url: '/admin/teachers', icon: BadgeCheck },
      { label: 'Payments', url: '/admin/payments', icon: Wallet },
      { label: 'Payouts', url: '/admin/payouts', icon: Wallet },
      { label: 'Bookings', url: '/admin/bookings', icon: CalendarDays },
      { label: 'Telegram bot', url: '/admin/telegram', icon: Megaphone },
    ],
  },
}

export function normalizeRole(role?: string | null): string {
  if (!role || role === 'user') return 'learner'
  return role
}
export function portalForRole(role?: string | null): Portal {
  const r = normalizeRole(role)
  return PORTALS[r === 'owner' ? 'admin' : r] ?? PORTALS.learner
}
export function inActivePortal(activeRole: string | undefined, roles?: readonly string[]): boolean {
  if (!roles || roles.length === 0) return true
  const active = normalizeRole(activeRole)
  if (active === 'owner') return roles.includes('owner') || roles.includes('admin')
  return roles.includes(active)
}
