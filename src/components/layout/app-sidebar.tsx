import { useAuthStore } from '@/stores/auth-store'
import { getDemoAccount } from '@/lib/demo-accounts'
import { type Role } from '@/lib/permissions'
import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
// import { AppTitle } from './app-title'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { SidebarSponsors } from './sidebar-sponsors'
import { TeamSwitcher } from './team-switcher'
import { type NavItem } from './types'

function itemVisible(item: NavItem, role: Role | undefined) {
  if (role && item.roles && !item.roles.includes(role)) return false
  return true
}

function filterItems(items: NavItem[], role: Role | undefined): NavItem[] {
  return items
    .filter((item) => itemVisible(item, role))
    .map((item) =>
      'items' in item && item.items
        ? {
            ...item,
            items: item.items.filter(
              (sub) => !role || !sub.roles || sub.roles.includes(role)
            ),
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
    .filter((group) => !role || !group.roles || group.roles.includes(role))
    .map((group) => ({ ...group, items: filterItems(group.items, role) }))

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
        <SidebarSponsors />
        <NavUser user={navUser} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
