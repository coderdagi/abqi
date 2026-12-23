import { getRouteApi } from '@tanstack/react-router'
import { Activity, ShieldCheck, UserCheck, UsersRound } from 'lucide-react'
import { useLiveState } from '@/lib/use-live'
import { LiveDataNotice } from '@/components/live-data-notice'
import { Card, CardContent } from '@/components/ui/card'
import { ConfigDrawer } from '@/components/config-drawer'
import { PageHero } from '@/components/dashboard/page-hero'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { UsersDialogs } from './components/users-dialogs'
import { UsersPrimaryButtons } from './components/users-primary-buttons'
import { UsersProvider } from './components/users-provider'
import { UsersTable } from './components/users-table'
import type { User } from './data/schema'
import { users as seedUsers } from './data/users'

const route = getRouteApi('/_authenticated/users/')

function buildStats(list: User[]) {
  return [
    {
      label: 'Total users',
      value: list.length,
      icon: UsersRound,
      tone: 'bg-tint-lilac text-primary',
    },
    {
      label: 'Active',
      value: list.filter((u) => u.status === 'active').length,
      icon: Activity,
      tone: 'bg-tint-mint text-success',
    },
    {
      label: 'Suspended',
      value: list.filter((u) => u.status === 'suspended').length,
      icon: ShieldCheck,
      tone: 'bg-tint-butter text-warning',
    },
    {
      label: 'Admins & owner',
      value: list.filter((u) => u.role === 'admin' || u.role === 'owner')
        .length,
      icon: UserCheck,
      tone: 'bg-tint-lilac text-primary',
    },
  ]
}

export function Users() {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  // Live directory from the API, honest unavailable state when the API is not configured.
  const { data: users, status: liveStatus, retry: retryLive } =
    useLiveState<User[]>('/users', seedUsers)
  const stats = buildStats(users)

  return (
    <UsersProvider>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <LiveDataNotice status={liveStatus} retry={retryLive} />
        <PageHero art='operations'>
          <div className='flex flex-wrap items-end justify-between gap-3'>
            <div className='min-w-0'>
              <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
                <span className='size-1.5 rounded-full bg-brand' />
                Operations
              </p>
              <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
                Users &amp; roles
              </h1>
              <p className='mt-2 max-w-2xl text-sm text-muted-foreground'>
                Manage Abqi accounts, roles and access — admin and owner only.
              </p>
            </div>
            <UsersPrimaryButtons />
          </div>
        </PageHero>

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          {stats.map((s) => (
            <Card key={s.label}>
              <CardContent className='flex items-center gap-4 p-5'>
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-2xl ${s.tone}`}
                >
                  <s.icon className='size-5' />
                </span>
                <div className='min-w-0'>
                  <p className='truncate text-sm text-muted-foreground'>
                    {s.label}
                  </p>
                  <p className='text-2xl font-semibold tracking-tight'>
                    {s.value}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <UsersTable data={users} search={search} navigate={navigate} />

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Demo sample data — not your real figures yet
        </p>
      </Main>

      <UsersDialogs />
    </UsersProvider>
  )
}
