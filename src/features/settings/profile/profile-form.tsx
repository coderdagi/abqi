import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { getDemoAccount } from '@/lib/demo-accounts'
import { fetchMe, type Me } from '@/lib/me'
import { Skeleton } from '@/components/ui/skeleton'
import { AdminEditor } from './admin-editor'
import { LearnerEditor } from './learner-editor'
import { OwnerEditor } from './owner-editor'
import { ParentEditor } from './parent-editor'
import { TeacherEditor } from './teacher-editor'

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
  const authEmail = useAuthStore((s) => s.auth.user?.email)
  const storeRole = useAuthStore((s) => s.auth.user?.role[0])

  return (
    <ProfileLoader
      key={authEmail ?? 'signed-out'}
      authEmail={authEmail}
      storeRole={storeRole}
    />
  )
}

function ProfileLoader({
  authEmail,
  storeRole,
}: {
  authEmail?: string
  storeRole?: string
}) {
  const [me, setMe] = useState<Me | null>(null)
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(Boolean(authEmail))

  useEffect(() => {
    if (!authEmail) return
    let cancelled = false
    fetchMe(authEmail)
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
  }, [authEmail])

  if (loading) return <ProfileSkeleton />

  const email = me?.email || authEmail || ''
  const demo = authEmail ? getDemoAccount(authEmail) : undefined
  const role = storeRole || me?.role || demo?.role || 'learner'

  const fallback: Me = {
    id: me?.id ?? null,
    name: me?.name || demo?.name || (email ? email.split('@')[0] : 'Abki user'),
    email,
    role,
    phone: me?.phone ?? '',
    status: me?.status ?? 'active',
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
          Could not reach the profile service — this editor still works in
          preview mode and will sync as soon as the API is reachable.
        </p>
      )}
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
