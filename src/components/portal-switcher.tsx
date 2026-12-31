import { Check, Loader2, Plus } from 'lucide-react'
import { portalForRole } from '@/lib/portals'
import { roleLabel } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { useRoleActions } from '@/components/role-switcher'

/**
 * Portal switcher: shows the CURRENT portal clearly and one tap per
 * other held role to switch portal. Used in the sidebar header and
 * the mobile More sheet so portals never mix/collapse together.
 */
export function PortalSwitcher({
  compact = false,
  onSwitch,
}: {
  compact?: boolean
  onSwitch?: () => void
}) {
  const { roles, activeRole, isOwner, missing, busyRole, switchRole, addRole } =
    useRoleActions()
  if (!roles.length) return null
  const portal = portalForRole(activeRole)
  const switchable = roles.filter((r) => r !== 'owner')

  return (
    <div className={cn('rounded-2xl p-3', compact ? 'mx-2' : '')}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl bg-gradient-to-r px-3 py-2.5',
          portal.banner
        )}
      >
        <span className='text-xl' aria-hidden>
          {portal.emoji}
        </span>
        <span className='min-w-0'>
          <span className='block truncate text-sm font-bold'>
            {portal.label}
          </span>
          {!compact && (
            <span className='block truncate text-xs opacity-90'>
              {portal.tagline}
            </span>
          )}
        </span>
      </div>
      {(switchable.length > 1 || (!isOwner && missing.length > 0)) && (
        <div className='mt-2 flex flex-wrap gap-1.5' aria-label='Switch portal'>
          {switchable.map((role) => {
            const active = role === activeRole
            return (
              <button
                key={role}
                type='button'
                disabled={active || busyRole !== null}
                aria-pressed={active}
                onClick={() => {
                  void switchRole(role)
                  onSwitch?.()
                }}
                className={cn(
                  'flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition',
                  active
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border text-muted-foreground hover:border-primary/50'
                )}
              >
                {busyRole === role ? (
                  <Loader2 className='size-3.5 animate-spin' aria-hidden />
                ) : active ? (
                  <Check className='size-3.5' aria-hidden />
                ) : (
                  <span aria-hidden>{portalForRole(role).emoji}</span>
                )}
                {roleLabel(role)}
              </button>
            )
          })}
          {!isOwner &&
            missing.map((role) => (
              <button
                key={`add-${role}`}
                type='button'
                disabled={busyRole !== null}
                onClick={() => {
                  void addRole(role)
                  onSwitch?.()
                }}
                className='flex min-h-9 items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary/50'
              >
                <Plus className='size-3.5' aria-hidden />
                {roleLabel(role)}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
