import { useAuthStore } from '@/stores/auth-store'
import type { DemoRole } from './demo-accounts'
import { isAdminRole } from './permissions'

/** Primary role of the signed-in user ('visitor' when signed out). */
export function currentUserRole(): DemoRole | 'user' | 'visitor' {
  const user = useAuthStore.getState().auth.user
  const role = user?.role[0]
  if (!role) return 'visitor'
  return role as DemoRole | 'user'
}

/** True when the signed-in user may open admin-only pages. */
export function currentUserIsAdmin(): boolean {
  return isAdminRole(currentUserRole())
}
