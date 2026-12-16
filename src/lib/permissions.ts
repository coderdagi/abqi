/**
 * Role permission matrix (spec §2 — PERMISSIONS table).
 *
 * Y = yes, own records only is modelled by the caller (e.g. a teacher can
 * only answer requests / record lessons for their own bookings).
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

const PERMISSION_MATRIX: Record<Permission, readonly Role[]> = {
  view_teachers: ['learner', 'parent', 'teacher', 'admin', 'owner'],
  create_booking: ['learner', 'parent'],
  answer_booking: ['teacher'],
  upload_payment_proof: ['learner', 'parent'],
  verify_payment: ['admin', 'owner'],
  view_id_documents: ['teacher', 'admin', 'owner'],
  approve_teacher: ['admin', 'owner'],
  record_lesson: ['teacher'],
  rate_lesson: ['learner', 'parent'],
  create_payout: ['admin', 'owner'],
  approve_ride: ['admin', 'owner'],
  approve_ride_over_limit: ['owner'],
  manage_admins_settings: ['owner'],
}

/** Roles that may open admin-only pages (/admin, /users, …). */
export const ADMIN_ROLES: readonly Role[] = ['admin', 'owner']

export function can(
  role: string | null | undefined,
  permission: Permission
): boolean {
  if (!role) return false
  return PERMISSION_MATRIX[permission].includes(role as Role)
}

export function hasAnyRole(
  role: string | null | undefined,
  roles: readonly Role[]
): boolean {
  if (!role) return false
  return roles.includes(role as Role)
}

export function isAdminRole(role: string | null | undefined): boolean {
  return hasAnyRole(role, ADMIN_ROLES)
}
