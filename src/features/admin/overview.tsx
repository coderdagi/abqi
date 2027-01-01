import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import {
  fetchFunnelDaily,
  summarizeFunnel,
  type FunnelDayRow,
} from '@/lib/funnel'
import { supabase, type AppRole } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { AdminHeader, PageMain, StatCard } from './components'
import { ManualAccounts } from './manual-accounts'

interface OverviewCounts {
  profiles: number
  profilesByRole: Partial<Record<AppRole, number>>
  teachers: number
  bookings: number
  paymentsWaiting: number
  completedLessons: number
  openDisputes: number
  reviews: number
}

async function fetchCounts(): Promise<{
  counts: OverviewCounts | null
  error: string | null
}> {
  const [
    profiles,
    teachers,
    bookings,
    paymentsWaiting,
    completedLessons,
    openDisputes,
    reviews,
  ] = await Promise.all([
    supabase.from('profiles').select('role'),
    supabase.from('teachers').select('*', { count: 'exact', head: true }),
    supabase.from('bookings').select('*', { count: 'exact', head: true }),
    supabase
      .from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'awaiting_verification'),
    supabase
      .from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'completed'),
    supabase
      .from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('dispute_opened', true),
    supabase.from('reviews').select('*', { count: 'exact', head: true }),
  ])

  const failed = [
    profiles,
    teachers,
    bookings,
    paymentsWaiting,
    completedLessons,
    openDisputes,
    reviews,
  ].find((result) => result.error)
  if (failed?.error) return { counts: null, error: failed.error.message }

  const profilesByRole: Partial<Record<AppRole, number>> = {}
  for (const row of (profiles.data ?? []) as { role: AppRole }[]) {
    profilesByRole[row.role] = (profilesByRole[row.role] ?? 0) + 1
  }

  return {
    counts: {
      profiles: profiles.data?.length ?? 0,
      profilesByRole,
      teachers: teachers.count ?? 0,
      bookings: bookings.count ?? 0,
      paymentsWaiting: paymentsWaiting.count ?? 0,
      completedLessons: completedLessons.count ?? 0,
      openDisputes: openDisputes.count ?? 0,
      reviews: reviews.count ?? 0,
    },
    error: null,
  }
}

const roleLabels: { role: AppRole; label: string }[] = [
  { role: 'learner', label: 'Learners' },
  { role: 'parent', label: 'Parents' },
  { role: 'teacher', label: 'Teacher accounts' },
  { role: 'admin', label: 'Admins' },
  { role: 'owner', label: 'Owners' },
]

/**
 * Aggregate funnel counters (Phase 4A): daily totals only, no
 * per-person data exists to show. Staff-only via RLS; if the
 * counters cannot be read this says so instead of showing numbers.
 */
function FunnelPanel() {
  const [rows, setRows] = useState<FunnelDayRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [days, setDays] = useState<7 | 30>(7)

  useEffect(() => {
    let cancelled = false
    fetchFunnelDaily().then((result) => {
      if (cancelled) return
      setRows(result.rows)
      setError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const steps = rows ? summarizeFunnel(rows, days) : []
  const started = steps[0]?.count ?? 0
  const confirmed = steps[steps.length - 1]?.count ?? 0
  const overall =
    started > 0 ? Math.round((confirmed / started) * 1000) / 10 : null

  return (
    <div className='rounded-2xl border bg-card p-4 sm:p-5'>
      <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
        <span className='font-medium'>Funnel — last {days} days</span>
        <div className='flex gap-1'>
          {([7, 30] as const).map((option) => (
            <Button
              key={option}
              size='sm'
              variant={days === option ? 'default' : 'outline'}
              className='rounded-full'
              onClick={() => setDays(option)}
            >
              {option} days
            </Button>
          ))}
        </div>
      </div>
      {error ? (
        <p className='mt-3 text-sm text-muted-foreground'>
          Funnel counters could not be loaded ({error}). No figures are
          shown rather than sample numbers.
        </p>
      ) : rows === null ? (
        <Skeleton className='mt-4 h-40 w-full rounded-2xl' />
      ) : (
        <>
          <div className='mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-5'>
            {steps.map((step) => (
              <div key={step.event}>
                <p className='text-sm text-muted-foreground'>{step.label}</p>
                <p className='mt-1 text-2xl font-semibold'>{step.count}</p>
                <p className='mt-1 text-xs text-muted-foreground'>
                  {step.conversionFromPrevious === null
                    ? '—'
                    : `${step.conversionFromPrevious}% of previous step`}
                </p>
              </div>
            ))}
          </div>
          <p className='mt-4 text-sm text-muted-foreground'>
            {overall === null
              ? 'Overall conversion appears once sign-ins are counted.'
              : `Overall: ${overall}% from sign-in started to booking confirmed.`}{' '}
            Daily totals only — no person, device or session is recorded,
            so steps count events in the period, not the same people
            tracked through.
          </p>
        </>
      )}
    </div>
  )
}

export function AdminOverview() {
  const [counts, setCounts] = useState<OverviewCounts | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchCounts().then((result) => {
      setCounts(result.counts)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  // Initial load: state already starts as 'loading', so the effect only
  // kicks off the fetch — it must not call setState synchronously.
  useEffect(() => {
    let cancelled = false
    fetchCounts().then((result) => {
      if (cancelled) return
      setCounts(result.counts)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <>
      <AdminHeader
        title='Overview'
        subtitle='Live counts from Supabase — no sample figures.'
        action={
          <Button asChild className='rounded-full'>
            <Link to='/admin/payments'>
              Review payments <ArrowRight className='ms-2 size-4' />
            </Link>
          </Button>
        }
      />
      <PageMain>
        <ManualAccounts />
        <FunnelPanel />
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load the overview counts
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {status === 'loading' ? (
          <Skeleton className='h-64 w-full rounded-2xl' />
        ) : counts ? (
          <>
            <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
              <StatCard
                label='Payments waiting'
                value={String(counts.paymentsWaiting)}
                hint='Bookings awaiting payment verification'
                hintClass={
                  counts.paymentsWaiting > 0
                    ? 'text-warning'
                    : 'text-muted-foreground'
                }
              />
              <StatCard
                label='Bookings'
                value={String(counts.bookings)}
                hint='All bookings in the database'
              />
              <StatCard
                label='Completed lessons'
                value={String(counts.completedLessons)}
                hint='Bookings marked completed'
              />
              <StatCard
                label='Open disputes'
                value={String(counts.openDisputes)}
                hint='Bookings with a dispute opened'
                hintClass={
                  counts.openDisputes > 0
                    ? 'text-warning'
                    : 'text-muted-foreground'
                }
              />
              <StatCard
                label='Teachers listed'
                value={String(counts.teachers)}
                hint='Rows in the public teacher directory'
              />
              <StatCard
                label='Reviews'
                value={String(counts.reviews)}
                hint='Reviews written for completed lessons'
              />
            </div>

            <div className='rounded-2xl border bg-card p-4 sm:p-5'>
              <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
                <span className='font-medium'>Profiles by role</span>
                <span className='text-muted-foreground'>
                  {counts.profiles} total
                </span>
              </div>
              {counts.profiles === 0 ? (
                <p className='mt-3 text-sm text-muted-foreground'>
                  No profiles yet.
                </p>
              ) : (
                <div className='mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-5'>
                  {roleLabels.map(({ role, label }) => (
                    <div key={role}>
                      <p className='text-sm text-muted-foreground'>{label}</p>
                      <p className='mt-1 text-2xl font-semibold'>
                        {counts.profilesByRole[role] ?? 0}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className='text-sm text-muted-foreground'>
              Audit entries are real (see Audit). Payouts and rides are in
              the admin menu: teacher payout requests and in-person travel
              fares, both decided manually and audit-logged.
            </p>
          </>
        ) : null}
      </PageMain>
    </>
  )
}
