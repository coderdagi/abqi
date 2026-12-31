import { useAuthStore } from '@/stores/auth-store'
import { isAdminRole, type Role } from './permissions'

/**
 * All roles the signed-in user holds, active (primary) first.
 * The auth store keeps them as `role: string[]` — [primary, ...additional]
 * mirroring profiles.role + profiles.additional_roles. Legacy 'user'
 * snapshots are normalised to 'learner'. Empty when signed out.
 */
export function currentUserRoles(): Role[] {
  const user = useAuthStore.getState().auth.user
  if (!user?.role?.length) return []
  const roles = user.role.map((r) => (r === 'user' ? 'learner' : r))
  return [...new Set(roles)] as Role[]
}

/** Primary (active) role of the signed-in user ('visitor' when signed out). */
export function currentUserRole(): Role {
  return currentUserRoles()[0] ?? 'visitor'
}

/** True when any held role may open admin-only pages (admin or owner). */
export function currentUserIsAdmin(): boolean {
  return isAdminRole(currentUserRoles())
}

/** True only for the one fixed owner account. */
export function currentUserIsOwner(): boolean {
  return currentUserRoles().includes('owner')
}
