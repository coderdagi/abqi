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
import { Skeleton } from '@/components/ui/skeleton'
import {
  LessonHero,
  ListRow,
  NoteCard,
  StatusBadge,
} from '@/components/dashboard/cards'
import { PageHeader } from '@/components/dashboard/page-header'
import { ProgressRing } from '@/components/dashboard/progress-ring'
import { StatTile } from '@/components/dashboard/stat-tile'

type Tone = 'success' | 'warning' | 'muted' | 'danger' | 'lilac'

const STATUS_LABEL: Record<BookingStatus, { label: string; tone: Tone }> = {
  requested: { label: 'Waiting for answer', tone: 'muted' },
  accepted: { label: 'To pay', tone: 'warning' },
  awaiting_verification: { label: 'Checking receipt', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  completed: { label: 'Completed', tone: 'muted' },
  declined: { label: 'Declined', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
  refunded: { label: 'Refunded', tone: 'success' },
}

const PAYMENT_STATUS: Record<
  BookingStatus,
  { label: string; className: string } | null
> = {
  requested: null,
  accepted: { label: 'Awaiting payment', className: 'text-warning' },
  awaiting_verification: {
    label: 'Checking receipt',
    className: 'text-warning',
  },
  confirmed: { label: 'Verified', className: 'text-success' },
  completed: { label: 'Verified', className: 'text-success' },
  declined: null,
  cancelled: null,
  refunded: { label: 'Refunded', className: 'text-muted-foreground' },
}

export function ParentDashboard({ name }: { name: string }) {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [children, setChildren] = useState<Child[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )

  useEffect(() => {
    Promise.all([fetchMyBookings(), fetchMyChildren()]).then(
      ([bookingsResult, childrenResult]) => {
        setBookings(bookingsResult.bookings)
        setChildren(childrenResult.children)
        setStatus('ready')
      }
    )
  }, [])

  const childById = useMemo(
    () => new Map(children.map((c) => [c.id, c])),
    [children]
  )

  const lessons = useMemo(
    () =>
      bookings.map((booking) => {
        const childName = childById.get(booking.childId ?? '')?.name ?? '—'
        const badge = STATUS_LABEL[booking.status]
        return [
          childName,
          booking.subject,
          booking.date,
          badge.label,
          badge.tone,
        ] as const
      }),
    [bookings, childById]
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
            p.label,
            p.className,
          ] as const
        }),
    [bookings]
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
        <Skeleton className='h-40 w-full rounded-2xl' />
        <div className='grid gap-3 sm:grid-cols-3'>
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className='h-28 w-full rounded-2xl' />
          ))}
        </div>
        <Skeleton className='h-64 w-full rounded-2xl' />
      </main>
    )
  }

  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      <PageHeader
        art='family'
        eyebrow='Parent dashboard'
        title={
          <>
            Welcome back,{name ? ` ${name}` : ''}{' '}
            <span className='animate-float-slow inline-block'>🌱</span>
          </>
        }
        description='You receive every class link, approve each booking, and see progress after every lesson.'
        actions={
          <>
            <Button asChild variant='outline'>
              <Link to='/children'>Manage children</Link>
            </Button>
            <Button asChild variant='brand'>
              <Link to='/teachers'>
                Find a teacher <ArrowRight className='size-4' />
              </Link>
            </Button>
          </>
        }
      />

      <div className='grid gap-3 sm:grid-cols-3'>
        <StatTile
          tint='lilac'
          icon={Users}
          label='Children accounts'
          value={
            <>
              {children.length}{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                managed by you
              </span>
            </>
          }
          hint={
            children.length > 0
              ? children.map((c) => `${c.name} · ${c.grade || '—'}`).join(', ')
              : 'Add a child to start booking lessons'
          }
        />
        <StatTile
          tint='mint'
          icon={CalendarDays}
          label='Lessons this month'
          value={
            <>
              {lessonsThisMonth.length}{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                booked
              </span>
            </>
          }
          hint={`${confirmedThisMonth} confirmed · ${waitingThisMonth} awaiting answer`}
        />
        <StatTile
          tint='butter'
          icon={CreditCard}
          label='Payments confirmed'
          value={<>{verifiedCount} / {payableCount || 0}</>}
          hint={
            payableCount - verifiedCount > 0
              ? `${payableCount - verifiedCount} receipt(s) being checked`
              : 'All caught up'
          }
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-[1.4fr_1fr]'>
        <div className='min-w-0 space-y-6'>
          {nextLesson ? (
            <LessonHero
              kicker='Next lesson · link sent to you'
              title={`${nextLesson.subject} · ${childById.get(nextLesson.childId ?? '')?.name ?? ''}`}
              subtitle={`${nextLesson.childName} with ${nextLesson.teacherName} · ${nextLesson.date}, ${nextLesson.time}`}
              status='Confirmed'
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
                    <ShieldCheck className='size-4' /> Adult nearby
                  </span>
                </>
              }
              action={
                <Button asChild variant='secondary' size='lg'>
                  <Link to='/lessons'>
                    Open class link <ArrowUpRight className='size-4' />
                  </Link>
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent className='p-6 text-center text-sm text-muted-foreground'>
                No confirmed lessons yet. Book a teacher to see your next
                lesson here.
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle>Lessons by child</CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/bookings'>All bookings</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {lessons.length === 0 ? (
                <p className='py-6 text-center text-sm text-muted-foreground'>
                  No bookings yet.
                </p>
              ) : (
                <div className='overflow-x-auto'>
                  <table className='w-full text-left text-sm'>
                    <thead className='text-muted-foreground'>
                      <tr className='text-[0.65rem] tracking-[0.12em] uppercase'>
                        <th className='pb-3 font-semibold'>Child</th>
                        <th className='pb-3 font-semibold'>Subject</th>
                        <th className='pb-3 font-semibold'>Date</th>
                        <th className='pb-3 font-semibold'>Status</th>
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
              <CardTitle>Class links &amp; reminders</CardTitle>
              <p className='text-sm text-muted-foreground'>
                Everything you need before each lesson.
              </p>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {nextLesson?.format === 'Online' && (
                <ListRow
                  icon={Video}
                  title="Join link for today's lesson"
                  meta={nextLesson.classLink || 'Link shared before class'}
                  hint={
                    <span className='font-medium text-success'>
                      Payment confirmed
                    </span>
                  }
                />
              )}
              {nextLesson?.format === 'In person' && (
                <ListRow
                  icon={MapPin}
                  title='In-person place &amp; time'
                  meta={`${nextLesson.date} · ${nextLesson.time} · ${nextLesson.area || 'agreed area'}`}
                  hint='Adult must stay nearby for under-18 learners'
                />
              )}
              {!nextLesson && (
                <p className='text-sm text-muted-foreground'>
                  Nothing scheduled yet.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className='min-w-0 space-y-6'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle className='flex items-center gap-2'>
                <Sparkles className='size-4 text-brand' /> Your children
              </CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/children'>Manage</Link>
              </Button>
            </CardHeader>
            <CardContent className='space-y-4'>
              {children.length === 0 ? (
                <p className='text-sm text-muted-foreground'>
                  No children added yet.
                </p>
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
                          : 'No bookings yet'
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
                <CreditCard className='size-4 text-brand' /> Payments
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2.5 text-sm'>
              {payments.length === 0 ? (
                <p className='text-muted-foreground'>No payments yet.</p>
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
                <Link to='/payments'>Payment help</Link>
              </Button>
            </CardContent>
          </Card>

          <NoteCard tint='butter' icon={Star} title='Rate a lesson'>
            After a completed lesson you can rate the teacher or report a
            problem within 48 hours.
          </NoteCard>

          <NoteCard
            tint='mint'
            icon={ShieldCheck}
            title='Your role as a parent'
          >
            You receive every class link, an adult stays nearby during lessons,
            and nothing is recorded without your consent. Teacher identity is
            verified for in-person lessons.
          </NoteCard>
        </div>
      </div>
    </main>
  )
}
