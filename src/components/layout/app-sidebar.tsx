import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { avatarOrDefault } from '@/lib/default-images'
import { fetchOwnProfile } from '@/lib/supabase'
import { useI18n } from '@/lib/i18n'
import { AppTitle } from './app-title'
import { useSidebarData } from '@/lib/nav-keys'
import { inActivePortal } from '@/lib/portals'
import { PortalSwitcher } from '@/components/portal-switcher'
import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { SidebarSponsors } from './sidebar-sponsors'
import { type NavItem } from './types'

// Separate portals: nav shows ONLY the active role's portal (+ shared
// Workspace). Other held roles are reached by switching portal, so
// Teacher/Student/Parent/Admin menus never stack/collapse together.
function itemVisible(item: NavItem, activeRole: string | undefined) {
  return inActivePortal(activeRole, item.roles)
}

function filterItems(
  items: NavItem[],
  activeRole: string | undefined
): NavItem[] {
  return items
    .filter((item) => itemVisible(item, activeRole))
    .map((item) =>
      'items' in item && item.items
        ? {
            ...item,
            items: item.items.filter((sub) =>
              inActivePortal(activeRole, sub.roles)
            ),
          }
        : item
    )
}

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const { auth } = useAuthStore()
  const localised = useSidebarData()
  const { t } = useI18n()

  const signedIn = auth.user
  const [avatar, setAvatar] = useState('')
  useEffect(() => {
    if (!signedIn) return
    let cancelled = false
    fetchOwnProfile().then((profile) => {
      if (!cancelled) setAvatar(avatarOrDefault(profile?.avatar_url, profile?.id ?? signedIn?.name))
    })
    return () => {
      cancelled = true
    }
  }, [signedIn?.accountNo])
  const roles = signedIn?.role
  const activeRole = roles?.[0]
  const navUser = signedIn
    ? {
        name: signedIn.name || (signedIn.email ? signedIn.email.split('@')[0] : 'Abqi user'),
        email: signedIn.email,
        avatar,
      }
    : sidebarData.user

  const navGroups = localised.navGroups
    .filter((group) => inActivePortal(activeRole, group.roles))
    .map((group) => ({
      ...group,
      items: filterItems(group.items, activeRole),
    }))
    .filter((group) => group.items.length > 0)

  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader>
        <AppTitle />
        {signedIn && (
          <div className='group-data-[collapsible=icon]:hidden'>
            <PortalSwitcher compact />
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((props) => (
          <NavGroup key={props.title} {...props} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <div className='grid gap-1.5 px-2 pb-1 group-data-[collapsible=icon]:hidden'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-[0.65rem] font-semibold tracking-[0.16em] text-sidebar-foreground/55 uppercase'>
              {t('common.language')}
            </span>
            <LanguageSwitcher
              compact
              className='size-8 border-0 bg-transparent shadow-none'
            />
          </div>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-[0.65rem] font-semibold tracking-[0.16em] text-sidebar-foreground/55 uppercase'>
              {t('common.theme')}
            </span>
            <ThemeToggle className='size-8' />
          </div>
        </div>
        <SidebarSponsors />
        <NavUser user={navUser} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
