/**
 * Multi-role helpers — one account can hold Teacher + Student + Parent
 * (profiles.role is the active/primary role, profiles.additional_roles
 * holds the rest). Admin is granted by the owner only; owner is fixed.
 *
 * Backend contract (Supabase RPCs, all checks server-side):
 *   add_my_role(p_role)            -> add teacher/learner/parent to myself
 *   set_active_role(p_role)        -> make a held role the active one
 *   owner_set_admin(p_user,p_grant)-> owner grants/removes Admin
 * Each RPC may return the held roles (text[] or { roles: [...] }); when it
 * returns nothing we compute the new set locally and the next auth sync
 * reconciles with the profile row.
 */
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth-store'
import type { SignupRole } from '@/lib/api-auth'
import { ROLE_LABELS, type Role } from '@/lib/permissions'

export const SELF_SERVICE_ROLES: readonly SignupRole[] = [
  'teacher',
  'learner',
  'parent',
]

export function roleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? role
}

/** Held roles from the auth-store snapshot, active first, de-duplicated. */
export function heldRoles(): string[] {
  const roles = useAuthStore.getState().auth.user?.role ?? []
  return [...new Set(roles.map((r) => (r === 'user' ? 'learner' : r)))]
}

function rolesFromRpc(data: unknown): string[] | null {
  if (Array.isArray(data) && data.every((r) => typeof r === 'string'))
    return data as string[]
  if (data && typeof data === 'object') {
    const roles = (data as { roles?: unknown }).roles
    if (Array.isArray(roles) && roles.every((r) => typeof r === 'string'))
      return roles as string[]
  }
  return null
}

/** Write a new held-roles set into the auth store (active role first). */
export function applyRolesToStore(roles: string[], active?: string) {
  const { auth } = useAuthStore.getState()
  if (!auth.user) return
  const unique = [...new Set(roles)]
  const ordered = active
    ? [active, ...unique.filter((r) => r !== active)]
    : unique
  auth.setUser({ ...auth.user, role: ordered })
}

async function callRoleRpc(
  fn: 'add_my_role' | 'set_active_role' | 'owner_set_admin',
  args: Record<string, unknown>
): Promise<string[] | null> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message || 'Could not update roles')
  return rolesFromRpc(data)
}

/**
 * Add a self-service role (Teacher/Student/Parent) to my own account and
 * make it active, so the UI immediately shows that role's tools.
 * Returns the new held-roles set (active first).
 */
export async function addMyRole(role: SignupRole): Promise<string[]> {
  const returned = await callRoleRpc('add_my_role', { p_role: role })
  const held = returned ?? [...heldRoles(), role]
  // Best-effort activation: the role is added either way; if activation
  // fails the user can still tap it in the switcher.
  try {
    await callRoleRpc('set_active_role', { p_role: role })
  } catch {
    // keep the added role; activation is retryable from the switcher
  }
  applyRolesToStore(held, role)
  return heldRoles()
}

/** Switch the active role to one the account already holds. */
export async function setActiveRole(role: string): Promise<string[]> {
  const returned = await callRoleRpc('set_active_role', { p_role: role })
  applyRolesToStore(returned ?? heldRoles(), role)
  return heldRoles()
}

/** Owner only: grant or remove Admin on another account (never the owner). */
export async function ownerSetAdmin(
  userId: string,
  grant: boolean
): Promise<void> {
  await callRoleRpc('owner_set_admin', { p_user: userId, p_grant: grant })
}
