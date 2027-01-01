import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { LogOut, Settings, CircleHelp, X } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { useSidebarData } from '@/lib/nav-keys'
import { inActivePortal, portalForRole } from '@/lib/portals'
import { roleLabel } from '@/lib/roles'
import { cn } from '@/lib/utils'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { LanguageSwitcher } from '@/components/language-switcher'
import type { NavGroup, NavItem } from '@/components/layout/types'
import { PortalSwitcher } from '@/components/portal-switcher'
import { SignOutDialog } from '@/components/sign-out-dialog'

// Separate portals: only the active role's portal shows here.
function itemVisible(item: NavItem, activeRole: string | undefined) {
  return inActivePortal(activeRole, item.roles)
}

function filterGroups(
  groups: NavGroup[],
  activeRole: string | undefined
): NavGroup[] {
  return groups
    .filter((g) => inActivePortal(activeRole, g.roles))
    .map((g) => ({
      ...g,
      items: g.items
        .filter((item) => itemVisible(item, activeRole))
        .map((item) =>
          item.items
            ? {
                ...item,
                items: item.items.filter((sub) => itemVisible(sub, activeRole)),
              }
            : item
        )
        .filter((item) => !item.items || item.items.length > 0),
    }))
    .filter((g) => g.items.length > 0)
}

interface MobileMoreSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function MobileMoreSheet({ open, onOpenChange }: MobileMoreSheetProps) {
  const [signOut, setSignOut] = useState(false)
  const roles = useAuthStore((s) => s.auth.user?.role)
  const role = roles?.[0] === 'user' ? 'learner' : roles?.[0]
  const user = useAuthStore((s) => s.auth.user)
  const { navGroups } = useSidebarData()
  const { t } = useI18n()
  const groups = filterGroups(navGroups, role)

  const displayName =
    user?.name ||
    (user?.email
      ? user.email.split('@')[0].replace(/[._-]/g, ' ')
      : 'Abqi user')
  const initials = displayName
    .split(' ')
    .map((p: string) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side='bottom'
          className='flex w-full max-w-none flex-col gap-0 overflow-y-auto p-0 sm:max-w-none'
        >
          <SheetHeader className='border-b border-border px-4 py-4'>
            <SheetTitle className='flex items-center justify-between text-base'>
              <span>{t('nav.menu')}</span>
              <button
                type='button'
                aria-label={t('common.close')}
                onClick={() => onOpenChange(false)}
                className='grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
              >
                <X className='size-4' />
              </button>
            </SheetTitle>
          </SheetHeader>

          <div className='flex items-center gap-3 border-b border-border px-4 py-4'>
            <span className='grid size-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground'>
              {initials}
            </span>
            <div className='min-w-0'>
              <p className='truncate text-sm font-semibold'>{displayName}</p>
              <p className='truncate text-xs text-muted-foreground capitalize'>
                {portalForRole(role).label}
                {roles && roles.length > 1
                  ? ` · also ${roles.slice(1).map(roleLabel).join(', ')}`
                  : ''}
                {user?.email ? ` · ${user.email}` : ''}
              </p>
            </div>
          </div>

          <div className='border-b border-border px-2 py-2'>
            <PortalSwitcher onSwitch={() => onOpenChange(false)} />
          </div>

          <nav className='flex-1 overflow-y-auto px-2 py-3'>
            {groups.map((group) => (
              <div key={group.title} className='mb-4'>
                <p className='px-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase'>
                  {group.title}
                </p>
                <ul className='space-y-0.5'>
                  {group.items.map((item) =>
                    item.items ? (
                      item.items.map((sub) =>
                        sub.url ? (
                          <li key={`${item.title}-${sub.title}`}>
                            <Link
                              to={sub.url}
                              onClick={() => onOpenChange(false)}
                              className='flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground'
                            >
                              {item.icon && <item.icon className='size-4' />}
                              {sub.title}
                            </Link>
                          </li>
                        ) : null
                      )
                    ) : (
                      <li key={item.title}>
                        <Link
                          to={item.url ?? '/dashboard'}
                          onClick={() => onOpenChange(false)}
                          className='flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground'
                        >
                          {item.icon && <item.icon className='size-4' />}
                          {item.title}
                          {item.badge && (
                            <span className='ms-auto grid min-w-5 place-items-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground'>
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      </li>
                    )
                  )}
                </ul>
              </div>
            ))}
          </nav>

          <div className='border-t border-border px-2 py-3'>
            <div className='flex items-center justify-between gap-2 px-2 pb-2'>
              <span className='text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase'>
                {t('common.language')}
              </span>
              <LanguageSwitcher />
            </div>
            <Link
              to='/settings'
              onClick={() => onOpenChange(false)}
              className='flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground'
            >
              <Settings className='size-4' /> {t('nav.settings')}
            </Link>
            <Link
              to='/help-center'
              onClick={() => onOpenChange(false)}
              className='flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground'
            >
              <CircleHelp className='size-4' /> {t('nav.help')}
            </Link>
            <button
              type='button'
              onClick={() => {
                onOpenChange(false)
                setSignOut(true)
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm text-destructive hover:bg-destructive/10'
              )}
            >
              <LogOut className='size-4' /> {t('nav.signout')}
            </button>
          </div>
        </SheetContent>
      </Sheet>
      <SignOutDialog open={signOut} onOpenChange={setSignOut} />
    </>
  )
}
