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
  buttonsOnly = false,
  onSwitch,
}: {
  compact?: boolean
  /** Dashboard header already names the portal — show switch buttons only. */
  buttonsOnly?: boolean
  onSwitch?: () => void
}) {
  const { roles, activeRole, isOwner, missing, busyRole, switchRole, addRole } =
    useRoleActions()
  if (!roles.length) return null
  const portal = portalForRole(activeRole)
  const switchable = roles.filter((r) => r !== 'owner')

  const PortalIcon = portal.icon
  const buttons = (switchable.length > 1 || (!isOwner && missing.length > 0)) && (
    <div className='flex flex-wrap gap-1.5' aria-label='Switch portal'>
      {switchable.map((role) => {
        const active = role === activeRole
        const Icon = portalForRole(role).icon
        return (
          <button key={role} type='button' disabled={active || busyRole !== null} aria-pressed={active}
            onClick={() => { void switchRole(role); onSwitch?.() }}
            className={cn('flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition-colors',
              active ? 'border-brand/40 bg-brand-soft text-foreground' : 'border-border text-muted-foreground hover:border-brand/40 hover:text-foreground')}>
            {busyRole === role ? <Loader2 className='size-3.5 animate-spin' aria-hidden />
              : active ? <Check className='size-3.5' aria-hidden /> : <Icon className='size-3.5' aria-hidden />}
            {roleLabel(role)}
          </button>
        )
      })}
      {!isOwner && missing.map((role) => (
        <button key={`add-${role}`} type='button' disabled={busyRole !== null}
          onClick={() => { void addRole(role); onSwitch?.() }}
          className='flex min-h-9 items-center gap-1 rounded-lg border border-dashed border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground'>
          <Plus className='size-3.5' aria-hidden />{roleLabel(role)}
        </button>
      ))}
    </div>
  )
  if (buttonsOnly) return buttons || null
  return (
    <div className={cn('p-2', compact ? 'mx-1' : '')}>
      <div className='flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5'>
        <span className='grid size-8 shrink-0 place-items-center rounded-md bg-brand-soft text-brand'>
          <PortalIcon className='size-4' aria-hidden />
        </span>
        <span className='min-w-0'>
          <span className='block truncate text-sm font-semibold'>{portal.label}</span>
          {!compact && <span className='block truncate text-xs text-muted-foreground'>{portal.tagline}</span>}
        </span>
      </div>
      {buttons && <div className='mt-2'>{buttons}</div>}
    </div>
  )
}
