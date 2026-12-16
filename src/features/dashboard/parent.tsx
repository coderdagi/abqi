import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  CalendarDays,
  CreditCard,
  MapPin,
  ShieldCheck,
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

const STATUS_LABEL: Record<
  BookingStatus,
  { label: string; className: string }
> = {
  requested: {
    label: 'Waiting for answer',
    className: 'bg-muted text-muted-foreground',
  },
  accepted: { label: 'To pay', className: 'bg-[#fff1cf] text-warning' },
  awaiting_verification: {
    label: 'Checking receipt',
    className: 'bg-[#fff1cf] text-warning',
  },
  confirmed: { label: 'Confirmed', className: 'bg-[#dff4e8] text-success' },
  completed: {
    label: 'Completed',
    className: 'bg-muted text-muted-foreground',
  },
  declined: {
    label: 'Declined',
    className: 'bg-destructive/10 text-destructive',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-muted text-muted-foreground',
  },
  refunded: { label: 'Refunded', className: 'bg-[#dff4e8] text-success' },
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
      badge.className,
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
    <>
      <header className='border-b bg-background/90 px-6 py-5 backdrop-blur lg:px-10'>
        <div className='flex items-center justify-between gap-4'>
          <div>
            <p className='text-sm font-semibold text-teal'>Parent dashboard</p>
            <h1 className='mt-1 text-2xl font-semibold tracking-tight'>
              Welcome back, {name}
            </h1>
          </div>
          <Button
            asChild
            className='rounded-full bg-primary hover:bg-primary/90'
          >
            <Link to='/teachers'>
              Find a teacher <ArrowRight className='ms-2 size-4' />
            </Link>
          </Button>
        </div>
      </header>
      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='grid gap-4 sm:grid-cols-3'>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#e9edff] text-primary'>
                <Users className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Children accounts
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  2{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    parent-managed
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#dff4e8] text-success'>
                <CalendarDays className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Lessons this month
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  5{' '}
                  <span className='text-sm font-normal text-success'>
                    4 confirmed
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#fff1cf] text-warning'>
                <CreditCard className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Payments confirmed
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  4 / 5{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    1 receipt checking
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
        <div className='grid gap-6 lg:grid-cols-[1.1fr_0.9fr]'>
          <div className='space-y-6'>
            <Card className='overflow-hidden border-0 bg-primary text-primary-foreground'>
              <CardContent className='p-6'>
                <div className='flex items-start justify-between gap-4'>
                  <div>
                    <p className='text-sm opacity-80'>
                      Next lesson · class link sent to you
                    </p>
                    <h2 className='mt-2 text-2xl font-semibold'>
                      Mathematics, Grade 8
                    </h2>
                    <p className='mt-1 text-sm opacity-80'>
                      Hana with Teacher Dawit · Today 4:00 PM
                    </p>
                  </div>
                  <span className='rounded-full bg-white/15 px-3 py-1 text-xs font-medium'>
                    Confirmed
                  </span>
                </div>
                <div className='mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4'>
                  <span className='flex items-center gap-2 text-sm'>
                    <Video className='size-4' /> 60 minutes · Online
                  </span>
                  <Button variant='secondary' className='rounded-full'>
                    <Link to='/learn'>Open class link</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Lessons by child</CardTitle>
              </CardHeader>
              <CardContent>
                <div className='overflow-x-auto'>
                  <table className='w-full text-left text-sm'>
                    <thead className='text-muted-foreground'>
                      <tr>
                        <th className='pb-3 font-medium'>Child</th>
                        <th className='pb-3 font-medium'>Subject</th>
                        <th className='pb-3 font-medium'>Date</th>
                        <th className='pb-3 font-medium'>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lessons.map(
                        ([child, subject, date, status, statusClass]) => (
                          <tr
                            key={`${child}-${subject}-${date}`}
                            className='border-t'
                          >
                            <td className='py-3 font-medium'>{child}</td>
                            <td className='py-3'>{subject}</td>
                            <td className='py-3 text-muted-foreground'>
                              {date}
                            </td>
                            <td className='py-3'>
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass}`}
                              >
                                {status}
                              </span>
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Class links & reminders</CardTitle>
                <p className='text-sm text-muted-foreground'>
                  Everything you need before each lesson.
                </p>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='flex items-start gap-3 rounded-xl border p-3'>
                  <span className='grid size-9 place-items-center rounded-xl bg-[#e9edff] text-primary'>
                    <Video className='size-4' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='font-medium'>Join link for today's lesson</p>
                    <p className='text-sm text-muted-foreground'>
                      Delivered to your account · opens at 3:55 PM
                    </p>
                  </div>
                </div>
                <div className='flex items-start gap-3 rounded-xl border p-3'>
                  <span className='grid size-9 place-items-center rounded-xl bg-[#fff1cf] text-warning'>
                    <MapPin className='size-4' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='font-medium'>In-person place & time</p>
                    <p className='text-sm text-muted-foreground'>
                      18 Dec · 3:30 PM · agreed Addis Ababa area
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
          <div className='space-y-6'>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Users className='size-5 text-teal' /> Your children
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='flex items-center justify-between rounded-xl border p-3 text-sm'>
                  <span className='font-medium'>Hana · Grade 8</span>
                  <span className='text-muted-foreground'>
                    Mathematics, English
                  </span>
                </div>
                <div className='flex items-center justify-between rounded-xl border p-3 text-sm'>
                  <span className='font-medium'>Mimi · Grade 5</span>
                  <span className='text-muted-foreground'>Guitar, English</span>
                </div>
                <Button
                  asChild
                  variant='outline'
                  className='w-full rounded-full'
                >
                  <Link to='/settings/account'>Manage accounts</Link>
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <CreditCard className='size-5 text-primary' /> Payments
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                {payments.map(([label, amount, state, stateClass]) => (
                  <div
                    key={label}
                    className='flex items-center justify-between gap-3 text-sm'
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
                  className='w-full rounded-full'
                >
                  <Link to='/help-center'>Payment help</Link>
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Star className='size-5 text-warning' /> Rate a lesson
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  After Thursday's lesson you can rate the teacher or report a
                  problem within 48 hours.
                </p>
                <Button asChild variant='outline' className='mt-4 rounded-full'>
                  <Link to='/learn'>Leave feedback</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>Your role as a parent</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                You receive every class link, an adult stays nearby during
                lessons, and nothing is recorded without your consent. Teacher
                identity is verified for in-person lessons.
              </p>
            </div>
          </CardContent>
        </Card>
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
                  fill='var(--highlight)'
                  radius={[6, 6, 0, 0]}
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
                  stroke='var(--primary)'
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type='monotone'
                  dataKey='english'
                  name='English'
                  stroke='var(--teal)'
                  strokeWidth={2}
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
    </>
  )
}
