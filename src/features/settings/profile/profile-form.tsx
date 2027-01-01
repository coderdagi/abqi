import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { fetchMe, type Me } from '@/lib/me'
import { Skeleton } from '@/components/ui/skeleton'
import { AdminEditor } from './admin-editor'
import { LearnerEditor } from './learner-editor'
import { OwnerEditor } from './owner-editor'
import { ParentEditor } from './parent-editor'
import { TeacherEditor } from './teacher-editor'
import { AvatarUpload } from './avatar-upload'
import { RoleSwitcherCard } from '@/components/role-switcher'

function ProfileSkeleton() {
  return (
    <div className='space-y-4' aria-busy='true' aria-label='Loading profile'>
      <Skeleton className='h-28 w-full rounded-2xl' />
      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]'>
        <div className='space-y-4'>
          <Skeleton className='h-56 w-full rounded-2xl' />
          <Skeleton className='h-44 w-full rounded-2xl' />
        </div>
        <Skeleton className='hidden h-64 w-full rounded-2xl lg:block' />
      </div>
    </div>
  )
}

/**
 * Role-specific profile dispatcher:
 *  - teacher → advanced multi-tab studio (subjects, pricing, credentials, availability)
 *  - learner/student → learning profile with student pass preview
 *  - parent → family profile with contact preferences
 *  - admin → operations profile + read-only permission overview
 *  - owner → super profile with organization details and all role powers
 */
export function ProfileForm() {
  const accountNo = useAuthStore((s) => s.auth.user?.accountNo)
  const storeRole = useAuthStore((s) => s.auth.user?.role[0])
  const storeName = useAuthStore((s) => s.auth.user?.name)

  return (
    <ProfileLoader
      key={accountNo ?? 'signed-in'}
      accountNo={accountNo}
      storeRole={storeRole}
      storeName={storeName}
    />
  )
}

function ProfileLoader({
  accountNo,
  storeRole,
  storeName,
}: {
  accountNo?: string
  storeRole?: string
  storeName?: string
}) {
  const [me, setMe] = useState<Me | null>(null)
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((data) => {
        if (cancelled) return
        setMe(data)
        setOffline(false)
      })
      .catch(() => {
        if (!cancelled) setOffline(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [accountNo])

  if (loading) return <ProfileSkeleton />

  const email = me?.email || ''
  const role = storeRole || me?.role || 'learner'

  const fallback: Me = {
    id: me?.id ?? null,
    name: me?.name || storeName || (email ? email.split('@')[0] : 'Abqi user'),
    email,
    role,
    roles: me?.roles?.length ? me.roles : [role],
    phone: me?.phone ?? '',
    avatarUrl: me?.avatarUrl ?? '',
    status: me?.status ?? 'active',
    roleChoicePending: me?.roleChoicePending ?? false,
    createdAt: me?.createdAt ?? null,
    prefs: me?.prefs ?? {},
  }

  const editorProps = {
    me: fallback,
    email,
    onSaved: (updated: Me) => setMe(updated),
  }

  return (
    <div className='space-y-3'>
      {offline && (
        <p className='rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-muted-foreground'>
          Could not load your saved profile — try refreshing the page or
          signing in again.
        </p>
      )}
      <RoleSwitcherCard />
      <AvatarUpload
        name={fallback.name}
        avatarUrl={fallback.avatarUrl}
        onChange={(url) =>
          setMe((prev) => (prev ? { ...prev, avatarUrl: url } : prev))
        }
      />
      {role === 'teacher' ? (
        <TeacherEditor {...editorProps} />
      ) : role === 'parent' ? (
        <ParentEditor {...editorProps} />
      ) : role === 'admin' ? (
        <AdminEditor {...editorProps} />
      ) : role === 'owner' ? (
        <OwnerEditor {...editorProps} />
      ) : (
        <LearnerEditor {...editorProps} />
      )}
    </div>
  )
}
