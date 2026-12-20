import { useAuthStore } from '@/stores/auth-store'
import { getDemoAccount } from '@/lib/demo-accounts'
import { visibleForRole, type Role } from '@/lib/permissions'
import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { ThemeToggle } from '@/components/theme-toggle'
// import { AppTitle } from './app-title'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { SidebarSponsors } from './sidebar-sponsors'
import { TeamSwitcher } from './team-switcher'
import { type NavItem } from './types'

function itemVisible(item: NavItem, role: Role | undefined) {
  return visibleForRole(role, item.roles)
}

function filterItems(items: NavItem[], role: Role | undefined): NavItem[] {
  return items
    .filter((item) => itemVisible(item, role))
    .map((item) =>
      'items' in item && item.items
        ? {
            ...item,
            items: item.items.filter((sub) => visibleForRole(role, sub.roles)),
          }
        : item
    )
}

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const { auth } = useAuthStore()

  const signedIn = auth.user
  const role = signedIn?.role[0] as Role | undefined
  const demoAccount = signedIn ? getDemoAccount(signedIn.email) : undefined
  const navUser = signedIn
    ? {
        name: demoAccount
          ? `${demoAccount.name} · ${demoAccount.label}`
          : signedIn.email.split('@')[0],
        email: signedIn.email,
        avatar: sidebarData.user.avatar,
      }
    : sidebarData.user

  const navGroups = sidebarData.navGroups
    .filter((group) => visibleForRole(role, group.roles))
    .map((group) => ({ ...group, items: filterItems(group.items, role) }))
    .filter((group) => group.items.length > 0)

  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader>
        <TeamSwitcher teams={sidebarData.teams} />

        {/* Replace <TeamSwitch /> with the following <AppTitle />
         /* if you want to use the normal app title instead of TeamSwitch dropdown */}
        {/* <AppTitle /> */}
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((props) => (
          <NavGroup key={props.title} {...props} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <div className='hidden items-center justify-between gap-2 px-2 pb-1 group-data-[collapsible=icon]:hidden'>
          <span className='text-[0.65rem] font-semibold tracking-[0.16em] text-sidebar-foreground/55 uppercase'>
            Theme
          </span>
          <ThemeToggle className='size-8' />
        </div>
        <SidebarSponsors />
        <NavUser user={navUser} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
