import { useAuthStore } from '@/stores/auth-store'
import { isAdminRole, type Role } from './permissions'

/** Primary role of the signed-in user ('visitor' when signed out). */
export function currentUserRole(): Role {
  const user = useAuthStore.getState().auth.user
  const role = user?.role[0]
  if (!role) return 'visitor'
  return role as Role
}

/** True when the signed-in user may open admin-only pages. */
export function currentUserIsAdmin(): boolean {
  return isAdminRole(currentUserRole())
}
