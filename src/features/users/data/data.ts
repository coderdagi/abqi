import { Baby, Shield, UserCheck, UserRound, Users } from 'lucide-react'
import { type UserStatus } from './schema'

export const callTypes = new Map<UserStatus, string>([
  ['active', 'bg-teal-100/30 text-teal-900 dark:text-teal-200 border-teal-200'],
  ['inactive', 'bg-neutral-300/40 border-neutral-300'],
  ['invited', 'bg-sky-200/40 text-sky-900 dark:text-sky-100 border-sky-300'],
  [
    'suspended',
    'bg-destructive/10 dark:bg-destructive/50 text-destructive dark:text-primary border-destructive/10',
  ],
])

export const roles = [
  {
    label: 'Owner',
    value: 'owner',
    icon: Shield,
  },
  {
    label: 'Admin',
    value: 'admin',
    icon: UserCheck,
  },
  {
    label: 'Teacher',
    value: 'teacher',
    icon: Users,
  },
  {
    label: 'Learner',
    value: 'learner',
    icon: UserRound,
  },
  {
    label: 'Parent',
    value: 'parent',
    icon: Baby,
  },
] as const

/**
 * Roles that may be assigned in the UI. The owner is one fixed account:
 * it can never be created, invited, promoted to, or edited away, so
 * 'owner' is deliberately not assignable (DB trigger enforces this too).
 */
export const assignableRoles = roles.filter((r) => r.value !== 'owner')
