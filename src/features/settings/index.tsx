import { Link, Outlet } from '@tanstack/react-router'
import { Monitor, Bell, Palette, Sparkles, Wrench, UserCog } from 'lucide-react'
import { versionLabel } from '@/lib/version'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { SidebarNav } from './components/sidebar-nav'

const sidebarNavItems = [
  {
    title: 'Profile',
    href: '/settings',
    icon: <UserCog size={18} />,
  },
  {
    title: 'Account',
    href: '/settings/account',
    icon: <Wrench size={18} />,
  },
  {
    title: 'Appearance',
    href: '/settings/appearance',
    icon: <Palette size={18} />,
  },
  {
    title: 'Notifications',
    href: '/settings/notifications',
    icon: <Bell size={18} />,
  },
  {
    title: 'Display',
    href: '/settings/display',
    icon: <Monitor size={18} />,
  },
]

export function Settings() {
  return (
    <>
      {/* ===== Top Heading ===== */}
      <Header>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              <span className='size-1.5 rounded-full bg-brand' />
              Workspace
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              Settings
            </h1>
            <p className='mt-2 max-w-2xl text-sm text-muted-foreground'>
              Manage your account settings and set e-mail preferences.
            </p>
          </div>
          <Button asChild variant='outline' className='gap-2'>
            <Link to='/welcome'>
              <Sparkles className='size-4' /> Replay welcome tour
            </Link>
          </Button>
        </div>
        <Separator className='my-4 opacity-70 lg:my-6' />
        <div className='flex flex-col space-y-2 md:space-y-2 lg:flex-row lg:space-y-0 lg:space-x-12'>
          <aside className='top-0 lg:sticky lg:w-1/5'>
            <SidebarNav items={sidebarNavItems} />
          </aside>
          <div className='w-full min-w-0 p-1'>
            <Outlet />
          </div>
        </div>
        <p className='mt-10 text-xs text-muted-foreground'>
          {versionLabel} ·{' '}
          <a
            href='/version.json'
            className='underline-offset-4 hover:underline'
          >
            Release info
          </a>{' '}
          · Help 0995270894
        </p>
      </Main>
    </>
  )
}
