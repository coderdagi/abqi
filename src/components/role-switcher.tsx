import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import type { SignupRole } from '@/lib/api-auth'
import {
  SELF_SERVICE_ROLES,
  addMyRole,
  heldRoles,
  roleLabel,
  setActiveRole,
} from '@/lib/roles'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/**
 * Shared role actions for the sidebar user menu and the Settings roles
 * card. Switching calls set_active_role, updates the auth store (active
 * role first, so sidebar/mobile/dashboard follow) and lands on the
 * dashboard. Adding calls add_my_role and activates the new role;
 * adding Teacher goes to /teacher-verification to upload ID/CV.
 */
export function useRoleActions() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.auth.user)
  const [busyRole, setBusyRole] = useState<string | null>(null)
  const roles = user ? heldRoles() : []
  const activeRole = roles[0]
  const isOwner = roles.includes('owner')
  const missing = SELF_SERVICE_ROLES.filter((r) => !roles.includes(r))

  async function switchRole(role: string) {
    if (role === activeRole || busyRole) return
    setBusyRole(role)
    try {
      await setActiveRole(role)
      toast.success(`Now using Abqi as ${roleLabel(role)}`)
      navigate({ to: '/dashboard' })
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not switch role'
      )
    } finally {
      setBusyRole(null)
    }
  }

  async function addRole(role: SignupRole) {
    if (busyRole) return
    setBusyRole(role)
    try {
      await addMyRole(role)
      if (role === 'teacher') {
        toast.success(
          'Teacher role added — upload your ID and CV to get verified'
        )
        navigate({ to: '/teacher-verification' })
      } else {
        toast.success(`${roleLabel(role)} role added to your account`)
        navigate({ to: '/dashboard' })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add role')
    } finally {
      setBusyRole(null)
    }
  }

  return { roles, activeRole, isOwner, missing, busyRole, switchRole, addRole }
}

/** Settings → Profile roles card: held roles, tap to switch, add missing. */
export function RoleSwitcherCard() {
  const { roles, activeRole, isOwner, missing, busyRole, switchRole, addRole } =
    useRoleActions()
  if (roles.length === 0) return null

  return (
    <section
      aria-label='Your roles'
      className='rounded-2xl border bg-card p-4 text-card-foreground'
    >
      <h3 className='text-base font-semibold'>Your roles</h3>
      <p className='mt-1 text-sm text-muted-foreground'>
        One account can be Teacher, Student and Parent. Tap a role to use
        Abqi as that role.
      </p>
      <div className='mt-3 flex flex-wrap gap-2'>
        {roles.map((role) => {
          const active = role === activeRole
          const switchable = SELF_SERVICE_ROLES.includes(role as SignupRole)
          return (
            <button
              key={role}
              type='button'
              disabled={!switchable || active || busyRole !== null}
              aria-pressed={active}
              onClick={() => void switchRole(role)}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition',
                active
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border text-muted-foreground hover:border-primary/50',
                (!switchable || active) && 'cursor-default'
              )}
            >
              {busyRole === role ? (
                <Loader2 className='size-4 animate-spin' aria-hidden />
              ) : active ? (
                <Check className='size-4' aria-hidden />
              ) : null}
              {roleLabel(role)}
              {active ? <span className='text-xs'>(active)</span> : null}
            </button>
          )
        })}
      </div>
      {isOwner ? (
        <p className='mt-3 text-sm text-muted-foreground'>
          Owner account — you already have every role&apos;s tools.
        </p>
      ) : missing.length > 0 ? (
        <div className='mt-4 flex flex-wrap items-center gap-2'>
          <span className='text-sm text-muted-foreground'>Add role:</span>
          {missing.map((role) => (
            <Button
              key={role}
              type='button'
              size='sm'
              variant='outline'
              className='min-h-11'
              disabled={busyRole !== null}
              onClick={() => void addRole(role)}
            >
              {busyRole === role ? (
                <Loader2 className='size-4 animate-spin' aria-hidden />
              ) : (
                <Plus className='size-4' aria-hidden />
              )}
              {roleLabel(role)}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
