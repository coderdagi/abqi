import { getRouteApi } from '@tanstack/react-router'
import { Activity, ShieldCheck, UserCheck, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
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
import { UsersProvider, useUsers } from './components/users-provider'
import { UsersTable } from './components/users-table'
import type { User } from './data/schema'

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
      value: list.filter(
        (u) =>
          u.role === 'admin' ||
          u.role === 'owner' ||
          u.roles?.includes('admin')
      ).length,
      icon: UserCheck,
      tone: 'bg-tint-lilac text-primary',
    },
  ]
}

interface ProfileRow {
  id: string
  name: string | null
  username: string | null
  telegram_username: string | null
  email: string | null
  phone: string | null
  role: User['role']
  additional_roles: string[] | null
  is_disabled: boolean | null
  avatar_url: string | null
  created_at: string
  updated_at: string | null
}

function toUser(r: ProfileRow): User {
  const parts = (r.name ?? '').trim().split(/\s+/)
  return {
    id: r.id,
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
    username: r.username ?? r.telegram_username ?? '—',
    email: r.email?.endsWith('@accounts.abqi.org.et') || r.email?.endsWith('@telegram.abqi.org.et') ? '—' : (r.email ?? '—'),
    phoneNumber: r.phone ?? '—',
    status: r.is_disabled ? 'suspended' : 'active',
    role: r.role,
    roles: [...new Set([r.role, ...(r.additional_roles ?? [])])],
    avatarUrl: r.avatar_url ?? undefined,
    createdAt: new Date(r.created_at),
    updatedAt: new Date(r.updated_at ?? r.created_at),
  }
}

export function Users() {
  return (
    <UsersProvider>
      <UsersInner />
    </UsersProvider>
  )
}

function UsersInner() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const { refreshKey } = useUsers()
  const [users, setUsers] = useState<User[]>([])
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    supabase
      .from('profiles')
      .select('id,name,username,telegram_username,email,phone,role,additional_roles,is_disabled,avatar_url,created_at,updated_at')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) { setLoadError('Could not load users.'); return }
        setLoadError('')
        setUsers(((data as ProfileRow[]) ?? []).map(toUser))
      })
    return () => { cancelled = true }
  }, [refreshKey])

  const stats = buildStats(users)

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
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

        {loadError && <p className='text-center text-sm text-destructive'>{loadError}</p>}
        {!loadError && users.length === 0 && (
          <p className='pb-2 text-center text-xs text-muted-foreground'>No users yet.</p>
        )}
      </Main>

      <UsersDialogs />
    </>
  )
}
