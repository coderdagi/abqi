/**
 * Role permission matrix (spec §2 — PERMISSIONS table).
 *
 * Y = yes, own records only is modelled by the caller (e.g. a teacher can
 * only answer requests / record lessons for their own bookings).
 *
 * The owner role has ALL powers: it passes every permission check and sees
 * every role's navigation, pages and actions (owner is included in every
 * matrix row and in `visibleForRole`).
 */
export type Role =
  'visitor' | 'user' | 'learner' | 'parent' | 'teacher' | 'admin' | 'owner'

export type Permission =
  | 'view_teachers'
  | 'create_booking'
  | 'answer_booking'
  | 'upload_payment_proof'
  | 'verify_payment'
  | 'view_id_documents'
  | 'approve_teacher'
  | 'record_lesson'
  | 'rate_lesson'
  | 'create_payout'
  | 'approve_ride'
  | 'approve_ride_over_limit'
  | 'manage_admins_settings'

export const PERMISSION_LABELS: Record<Permission, string> = {
  view_teachers: 'Browse and search teachers',
  create_booking: 'Create and manage bookings',
  answer_booking: 'Answer and manage lesson requests',
  upload_payment_proof: 'Upload payment proof',
  verify_payment: 'Verify payments',
  view_id_documents: 'Review teacher ID and credentials',
  approve_teacher: 'Approve or reject teachers',
  record_lesson: 'Record lessons and attendance',
  rate_lesson: 'Rate teachers and lessons',
  create_payout: 'Create teacher payouts',
  approve_ride: 'Approve travel claims',
  approve_ride_over_limit: 'Approve rides above the limit',
  manage_admins_settings: 'Manage admins and platform settings',
}

const ALL_ROLES: readonly Role[] = [
  'learner',
  'parent',
  'teacher',
  'admin',
  'owner',
]

const PERMISSION_MATRIX: Record<Permission, readonly Role[]> = {
  view_teachers: ['learner', 'parent', 'teacher', 'admin', 'owner'],
  create_booking: ['learner', 'parent', 'owner'],
  answer_booking: ['teacher', 'owner'],
  upload_payment_proof: ['learner', 'parent', 'owner'],
  verify_payment: ['admin', 'owner'],
  view_id_documents: ['teacher', 'admin', 'owner'],
  approve_teacher: ['admin', 'owner'],
  record_lesson: ['teacher', 'owner'],
  rate_lesson: ['learner', 'parent', 'owner'],
  create_payout: ['admin', 'owner'],
  approve_ride: ['admin', 'owner'],
  approve_ride_over_limit: ['admin', 'owner'],
  manage_admins_settings: ['owner'],
}

/** Roles that may open admin-only pages (/admin, /users, …). */
export const ADMIN_ROLES: readonly Role[] = ['admin', 'owner']

export const ROLE_LABELS: Record<Role, string> = {
  visitor: 'Visitor',
  user: 'User',
  learner: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  admin: 'Admin',
  owner: 'Owner',
}

/** One role, or every role an account holds (multi-role accounts). */
export type RoleInput = string | readonly string[] | null | undefined

function normalizeRoles(role: RoleInput): string[] {
  if (!role) return []
  const list = Array.isArray(role) ? role : [role]
  return list.filter(Boolean).map((r) => (r === 'user' ? 'learner' : r))
}

/** True when any held role may do `permission`; owner may do everything. */
export function can(role: RoleInput, permission: Permission): boolean {
  const held = normalizeRoles(role)
  if (held.length === 0) return false
  if (held.includes('owner')) return true
  return held.some((r) => PERMISSION_MATRIX[permission].includes(r as Role))
}

export function hasAnyRole(role: RoleInput, roles: readonly Role[]): boolean {
  const held = normalizeRoles(role)
  if (held.length === 0) return false
  if (held.includes('owner') && roles.length > 0) return true
  return held.some((r) => roles.includes(r as Role))
}

export function isAdminRole(role: RoleInput): boolean {
  return hasAnyRole(role, ADMIN_ROLES)
}

/**
 * Navigation visibility: visible when ANY held role matches; the owner
 * sees every group/item from every role (student, parent, teacher, admin
 * and owner tools side by side). No role (signed out) keeps the previous
 * behaviour of showing unrestricted groups only via empty `roles`.
 */
export function visibleForRole(
  role: RoleInput,
  roles?: readonly Role[]
): boolean {
  const held = normalizeRoles(role)
  if (held.length === 0) return true
  if (!roles || roles.length === 0) return true
  if (held.includes('owner')) return true
  return held.some((r) => roles.includes(r as Role))
}

export function permissionsForRole(role: RoleInput): Permission[] {
  const all = Object.keys(PERMISSION_MATRIX) as Permission[]
  if (normalizeRoles(role).includes('owner')) return all
  return all.filter((permission) => can(role, permission))
}

export { ALL_ROLES, PERMISSION_MATRIX }
