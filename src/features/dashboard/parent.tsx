import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CreditCard,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Video,
} from 'lucide-react'
import { fetchMyBookings, type Booking, type BookingStatus } from '@/lib/bookings'
import { fetchMyChildren, type Child } from '@/lib/children'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  LessonHero,
  ListRow,
  NoteCard,
  StatusBadge,
} from '@/components/dashboard/cards'
import { PageHeader } from '@/components/dashboard/page-header'
import { ProgressRing } from '@/components/dashboard/progress-ring'
import { useI18n } from '@/lib/i18n'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { StatTile } from '@/components/dashboard/stat-tile'

type Tone = 'success' | 'warning' | 'muted' | 'danger' | 'lilac'

const STATUS_LABEL: Record<BookingStatus, { labelKey: string; tone: Tone }> = {
  requested: { labelKey: 'status.requested', tone: 'muted' },
  accepted: { labelKey: 'status.accepted', tone: 'warning' },
  awaiting_verification: {
    labelKey: 'status.awaiting_verification',
    tone: 'warning',
  },
  confirmed: { labelKey: 'status.confirmed', tone: 'success' },
  completed: { labelKey: 'status.completed', tone: 'muted' },
  declined: { labelKey: 'status.declined', tone: 'danger' },
  cancelled: { labelKey: 'status.cancelled', tone: 'muted' },
  refunded: { labelKey: 'status.refunded', tone: 'success' },
}

const PAYMENT_STATUS: Record<
  BookingStatus,
  { labelKey: string; className: string } | null
> = {
  requested: null,
  accepted: { labelKey: 'status.awaiting_payment', className: 'text-warning' },
  awaiting_verification: {
    labelKey: 'status.awaiting_verification',
    className: 'text-warning',
  },
  confirmed: { labelKey: 'status.verified', className: 'text-success' },
  completed: { labelKey: 'status.verified', className: 'text-success' },
  declined: null,
  cancelled: null,
  refunded: { labelKey: 'status.refunded', className: 'text-muted-foreground' },
}

export function ParentDashboard({ name }: { name: string }) {
  const { t } = useI18n()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [children, setChildren] = useState<Child[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [loadError, setLoadError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    Promise.all([fetchMyBookings(), fetchMyChildren()]).then(
      ([bookingsResult, childrenResult]) => {
        setBookings(bookingsResult.bookings)
        setChildren(childrenResult.children)
        const err = bookingsResult.error ?? childrenResult.error
        setLoadError(err)
        setStatus(err ? 'error' : 'ready')
      }
    )
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchMyBookings(), fetchMyChildren()]).then(
      ([bookingsResult, childrenResult]) => {
        if (cancelled) return
        setBookings(bookingsResult.bookings)
        setChildren(childrenResult.children)
        const err = bookingsResult.error ?? childrenResult.error
        setLoadError(err)
        setStatus(err ? 'error' : 'ready')
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  const childById = useMemo(
    () => new Map(children.map((c) => [c.id, c])),
    [children]
  )

  const lessons = useMemo(
    () =>
      bookings.map((booking) => {
        const childName = (booking.childId ? childById.get(booking.childId)?.name : booking.childName) ?? '—'
        const badge = STATUS_LABEL[booking.status]
        return [
          childName,
          booking.subject,
          booking.date,
          t(badge.labelKey),
          badge.tone,
        ] as const
      }),
    [bookings, childById, t]
  )

  const payments = useMemo(
    () =>
      bookings
        .filter((b) => PAYMENT_STATUS[b.status] !== null)
        .map((b) => {
          const p = PAYMENT_STATUS[b.status]!
          return [
            `${b.subject} · ${b.date}`,
            `ETB ${b.priceEtb}`,
            t(p.labelKey),
            p.className,
          ] as const
        }),
    [bookings, t]
  )

  const nextLesson = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'confirmed')
        .sort(
          (a, b) =>
            new Date(`${a.date}T00:00:00`).getTime() -
            new Date(`${b.date}T00:00:00`).getTime()
        )[0],
    [bookings]
  )

  const lessonsThisMonth = bookings.filter((b) => {
    const d = new Date(`${b.date}T00:00:00`)
    return (
      !Number.isNaN(d.getTime()) &&
      d.getMonth() === new Date().getMonth() &&
      d.getFullYear() === new Date().getFullYear()
    )
  })
  const confirmedThisMonth = lessonsThisMonth.filter(
    (b) => b.status === 'confirmed' || b.status === 'completed'
  ).length
  const waitingThisMonth = lessonsThisMonth.filter(
    (b) => b.status === 'requested'
  ).length

  const payableCount = bookings.filter(
    (b) => PAYMENT_STATUS[b.status] !== null
  ).length
  const verifiedCount = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'completed'
  ).length

  if (status === 'loading') {
    return (
      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <LoadingState rows={3} />
      </main>
    )
  }

  if (status === 'error') {
    return (
      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <EmptyState
          tone='error'
          title={t('dash.load_error')}
          description={loadError ?? undefined}
          action={{ label: t('state.try_again'), onClick: load }}
          secondaryAction={{ label: t('state.go_bookings'), to: '/bookings' }}
        />
      </main>
    )
  }

  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      <PageHeader
        art='family'
        eyebrow={t('parent.eyebrow')}
        title={
          <>
            {t('parent.welcome_back')}
            {name ? `, ${name}` : ''}{' '}
            <span className='animate-float-slow inline-block'>🌱</span>
          </>
        }
        description={t('parent.sub')}
        actions={
          <>
            <Button asChild variant='outline'>
              <Link to='/children'>{t('parent.manage_children')}</Link>
            </Button>
            <Button asChild variant='brand'>
              <Link to='/teachers'>
                {t('state.find_teacher')} <ArrowRight className='size-4' />
              </Link>
            </Button>
          </>
        }
      />

      <div className='grid gap-3 sm:grid-cols-3'>
        <StatTile
          tint='lilac'
          icon={Users}
          label={t('parent.children_accounts')}
          value={
            <>
              {children.length}{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                {t('parent.managed_by_you')}
              </span>
            </>
          }
          hint={
            children.length > 0
              ? children.map((c) => `${c.name} · ${c.grade || '—'}`).join(', ')
              : t('parent.add_child_start')
          }
        />
        <StatTile
          tint='mint'
          icon={CalendarDays}
          label={t('parent.lessons_month')}
          value={
            <>
              {lessonsThisMonth.length}{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                {t('parent.booked')}
              </span>
            </>
          }
          hint={t('parent.month_hint', {
            confirmed: confirmedThisMonth,
            waiting: waitingThisMonth,
          })}
        />
        <StatTile
          tint='butter'
          icon={CreditCard}
          label={t('parent.payments_confirmed')}
          value={<>{verifiedCount} / {payableCount || 0}</>}
          hint={
            payableCount - verifiedCount > 0
              ? t('parent.receipts_checking', {
                count: payableCount - verifiedCount,
              })
              : t('parent.all_caught_up')
          }
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-[1.4fr_1fr]'>
        <div className='min-w-0 space-y-6'>
          {nextLesson ? (
            <LessonHero
              kicker={t('parent.next_lesson_kicker')}
              title={`${nextLesson.subject} · ${(nextLesson.childId ? childById.get(nextLesson.childId)?.name : nextLesson.childName) ?? ''}`}
              subtitle={t('parent.with_teacher', {
                child: nextLesson.childName,
                teacher: nextLesson.teacherName,
                date: nextLesson.date,
                time: nextLesson.time,
              })}
              status={t('status.confirmed')}
              image='/images/brand/hero-learner.webp'
              meta={
                <>
                  <span className='flex items-center gap-2'>
                    <Video className='size-4' /> {nextLesson.format}
                  </span>
                  <span className='flex items-center gap-2'>
                    <CalendarDays className='size-4' /> {nextLesson.time}
                  </span>
                  <span className='flex items-center gap-2'>
                    <ShieldCheck className='size-4' /> {t('parent.adult_nearby')}
                  </span>
                </>
              }
              action={
                <Button asChild variant='secondary' size='lg'>
                  <Link to='/lessons'>
                    {t('parent.open_class_link')}{' '}
                    <ArrowUpRight className='size-4' />
                  </Link>
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={t('parent.no_confirmed')}
              description={t('parent.no_confirmed_next')}
              action={{ label: t('state.find_teacher'), to: '/teachers' }}
              secondaryAction={{
                label: t('state.go_bookings'),
                to: '/bookings',
              }}
            />
          )}

          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle>{t('parent.lessons_by_child')}</CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/bookings'>{t('dash.all_bookings')}</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {lessons.length === 0 ? (
                <EmptyState
                  title={t('easy.no_bookings')}
                  description={t('dash.no_bookings_next')}
                  action={{
                    label: t('state.find_teacher'),
                    to: '/teachers',
                  }}
                />
              ) : (
                <div className='overflow-x-auto'>
                  <table className='w-full text-left text-sm'>
                    <thead className='text-muted-foreground'>
                      <tr className='text-[0.65rem] tracking-[0.12em] uppercase'>
                        <th className='pb-3 font-semibold'>{t('parent.child')}</th>
                        <th className='pb-3 font-semibold'>{t('parent.subject')}</th>
                        <th className='pb-3 font-semibold'>{t('parent.date')}</th>
                        <th className='pb-3 font-semibold'>{t('parent.status_col')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lessons.map(([child, subject, date, label, tone]) => (
                        <tr
                          key={`${child}-${subject}-${date}`}
                          className='border-t border-border/60'
                        >
                          <td className='py-3 font-medium'>{child}</td>
                          <td className='py-3 text-muted-foreground'>
                            {subject}
                          </td>
                          <td className='py-3 text-muted-foreground'>{date}</td>
                          <td className='py-3'>
                            <StatusBadge tone={tone}>{label}</StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('parent.links_title')}</CardTitle>
              <p className='text-sm text-muted-foreground'>
                {t('parent.links_sub')}
              </p>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {nextLesson?.format === 'Online' && (
                <ListRow
                  icon={Video}
                  title={t('parent.join_link_today')}
                  meta={nextLesson.classLink || t('parent.link_before_class')}
                  hint={
                    <span className='font-medium text-success'>
                      {t('parent.payment_confirmed')}
                    </span>
                  }
                />
              )}
              {nextLesson?.format === 'In person' && (
                <ListRow
                  icon={MapPin}
                  title={t('parent.in_person_place')}
                  meta={`${nextLesson.date} · ${nextLesson.time} · ${nextLesson.area || t('parent.agreed_area')}`}
                  hint={t('parent.adult_nearby_u18')}
                />
              )}
              {!nextLesson && (
                <EmptyState
                  title={t('parent.nothing_scheduled')}
                  description={t('parent.nothing_scheduled_next')}
                  action={{
                    label: t('state.go_bookings'),
                    to: '/bookings',
                  }}
                />
              )}
            </CardContent>
          </Card>
        </div>

        <div className='min-w-0 space-y-6'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle className='flex items-center gap-2'>
                <Sparkles className='size-4 text-brand' /> {t('parent.your_children')}
              </CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/children'>{t('parent.manage')}</Link>
              </Button>
            </CardHeader>
            <CardContent className='space-y-4'>
              {children.length === 0 ? (
                <EmptyState
                  title={t('parent.no_children')}
                  description={t('parent.no_children_next')}
                  action={{ label: t('parent.add_child'), to: '/children' }}
                />
              ) : (
                children.map((child) => {
                  const childBookings = bookings.filter(
                    (b) => b.childId === child.id
                  )
                  const completedCount = childBookings.filter(
                    (b) => b.status === 'completed'
                  ).length
                  const percent =
                    childBookings.length === 0
                      ? 0
                      : Math.round(
                          (completedCount / childBookings.length) * 100
                        )
                  return (
                    <ProgressRing
                      key={child.id}
                      value={percent}
                      size={80}
                      label={`${child.name} · ${child.grade || '—'}`}
                      caption={
                        child.subjects.length > 0
                          ? child.subjects.join(', ')
                          : t('easy.no_bookings')
                      }
                    />
                  )
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <CreditCard className='size-4 text-brand' /> {t('parent.payments')}
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2.5 text-sm'>
              {payments.length === 0 ? (
                <EmptyState
                  title={t('easy.no_payments')}
                  description={t('easy.no_payments_next')}
                  action={{
                    label: t('state.go_bookings'),
                    to: '/bookings',
                  }}
                />
              ) : (
                payments.map(([label, amount, state, stateClass]) => (
                  <div
                    key={label}
                    className='flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-3.5 py-3'
                  >
                    <span className='min-w-0 truncate text-muted-foreground'>
                      {label}
                    </span>
                    <span className='font-medium whitespace-nowrap'>
                      {amount}{' '}
                      <span className={`text-xs font-normal ${stateClass}`}>
                        {state}
                      </span>
                    </span>
                  </div>
                ))
              )}
              <Button
                asChild
                variant='outline'
                size='sm'
                className='mt-1 w-full'
              >
                <Link to='/payments'>{t('parent.payment_help')}</Link>
              </Button>
            </CardContent>
          </Card>

          <NoteCard tint='butter' icon={Star} title={t('parent.rate_title')}>
            {t('parent.rate_sub')}
          </NoteCard>

          <NoteCard
            tint='mint'
            icon={ShieldCheck}
            title={t('parent.role_title')}
          >
            {t('parent.role_sub')}
          </NoteCard>
        </div>
      </div>
    </main>
  )
}
