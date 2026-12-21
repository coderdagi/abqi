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
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  bookings as seedBookings,
  payments as dbPayments,
  getChild,
  type Booking,
  type BookingStatus,
  type Payment,
} from '@/lib/db'
import { useLive } from '@/lib/use-live'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  CHART_AXIS,
  CHART_GRID,
  CHART_TOOLTIP,
  InsightCard,
} from '@/components/charts/insight-card'
import {
  LessonHero,
  ListRow,
  NoteCard,
  StatusBadge,
} from '@/components/dashboard/cards'
import { PageHeader } from '@/components/dashboard/page-header'
import { ProgressRing } from '@/components/dashboard/progress-ring'
import { StatTile } from '@/components/dashboard/stat-tile'

const spending = [
  { subject: 'Mathematics', etb: 2400 },
  { subject: 'English', etb: 1800 },
  { subject: 'Guitar', etb: 1350 },
  { subject: 'Physics', etb: 1200 },
]

const childProgress = [
  { week: 'W1', math: 58, english: 44 },
  { week: 'W2', math: 61, english: 47 },
  { week: 'W3', math: 63, english: 49 },
  { week: 'W4', math: 67, english: 52 },
  { week: 'W5', math: 70, english: 55 },
  { week: 'W6', math: 74, english: 58 },
]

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

function buildLessons(list: Booking[]) {
  return list.map((booking) => {
    const childName = getChild(booking.childId)?.name ?? booking.teacher
    const badge = STATUS_LABEL[booking.status]
    return [
      childName,
      booking.subject,
      booking.date,
      badge.label,
      badge.tone,
    ] as const
  })
}

function buildPayments(list: Payment[]) {
  return list.map(
    (payment) =>
      [
        `${payment.subject} · ${payment.date}`,
        payment.amount,
        payment.status,
        payment.statusClass,
      ] as const
  )
}

export function ParentDashboard({ name }: { name: string }) {
  // Live rows from the API, seed data when the backend is offline.
  const apiBookings = useLive<Booking[]>('/bookings', seedBookings)
  const apiPayments = useLive<Payment[]>('/payments', dbPayments)
  const lessons = buildLessons(apiBookings)
  const payments = buildPayments(apiPayments)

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
              2{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                managed by you
              </span>
            </>
          }
          hint='Hana · Grade 8, Mimi · Grade 5'
        />
        <StatTile
          tint='mint'
          icon={CalendarDays}
          label='Lessons this month'
          value={
            <>
              5{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                booked
              </span>
            </>
          }
          hint='4 confirmed · 1 awaiting answer'
        />
        <StatTile
          tint='butter'
          icon={CreditCard}
          label='Payments confirmed'
          value={<>4 / 5</>}
          hint='1 receipt is being checked'
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-[1.4fr_1fr]'>
        <div className='min-w-0 space-y-6'>
          <LessonHero
            kicker='Next lesson · link sent to you'
            title='Mathematics · Grade 8'
            subtitle='Hana with Teacher Dawit · Today, 4:00 PM'
            status='Confirmed'
            image='/images/brand/hero-learner.webp'
            meta={
              <>
                <span className='flex items-center gap-2'>
                  <Video className='size-4' /> Online
                </span>
                <span className='flex items-center gap-2'>
                  <CalendarDays className='size-4' /> 60 minutes
                </span>
                <span className='flex items-center gap-2'>
                  <ShieldCheck className='size-4' /> Adult nearby
                </span>
              </>
            }
            action={
              <Button asChild variant='secondary' size='lg'>
                <Link to='/learn'>
                  Open class link <ArrowUpRight className='size-4' />
                </Link>
              </Button>
            }
          />

          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle>Lessons by child</CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/bookings'>All bookings</Link>
              </Button>
            </CardHeader>
            <CardContent>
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
                    {lessons.map(([child, subject, date, status, tone]) => (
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
                          <StatusBadge tone={tone}>{status}</StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
              <ListRow
                icon={Video}
                title="Join link for today's lesson"
                meta='Delivered to your account · opens at 3:55 PM'
                hint={
                  <span className='font-medium text-success'>
                    Payment confirmed
                  </span>
                }
              />
              <ListRow
                icon={MapPin}
                title='In-person place &amp; time'
                meta='18 Dec · 3:30 PM · agreed Addis Ababa area'
                hint='Adult must stay nearby for under-18 learners'
              />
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
              <ProgressRing
                value={74}
                size={80}
                label='Hana · Grade 8'
                caption='Mathematics, English'
              />
              <ProgressRing
                value={61}
                size={80}
                color='var(--teal)'
                label='Mimi · Grade 5'
                caption='Guitar, English'
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <CreditCard className='size-4 text-brand' /> Payments
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2.5 text-sm'>
              {payments.map(([label, amount, state, stateClass]) => (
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
              ))}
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
            After Thursday&apos;s lesson you can rate the teacher or report a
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

      <section aria-label='Insights' className='grid gap-4 lg:grid-cols-2'>
        <InsightCard
          title='Spending by subject'
          description='Paid lessons this term (ETB)'
        >
          <ResponsiveContainer width='100%' height='100%'>
            <BarChart data={spending}>
              <CartesianGrid {...CHART_GRID} />
              <XAxis dataKey='subject' {...CHART_AXIS} />
              <YAxis {...CHART_AXIS} width={40} />
              <Tooltip {...CHART_TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
              <Bar
                dataKey='etb'
                name='ETB'
                fill='var(--chart-5)'
                radius={[999, 999, 6, 6]}
              />
            </BarChart>
          </ResponsiveContainer>
        </InsightCard>
        <InsightCard
          title="Hana's progress"
          description='Mastery trend over 6 weeks (%)'
        >
          <ResponsiveContainer width='100%' height='100%'>
            <LineChart data={childProgress}>
              <CartesianGrid {...CHART_GRID} />
              <XAxis dataKey='week' {...CHART_AXIS} />
              <YAxis domain={[0, 100]} {...CHART_AXIS} width={34} />
              <Tooltip {...CHART_TOOLTIP} />
              <Line
                type='monotone'
                dataKey='math'
                name='Mathematics'
                stroke='var(--chart-1)'
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type='monotone'
                dataKey='english'
                name='English'
                stroke='var(--chart-2)'
                strokeWidth={2.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </InsightCard>
      </section>

      <p className='pb-2 text-center text-xs text-muted-foreground'>
        Sample data · Phase 1 preview
      </p>
    </main>
  )
}
