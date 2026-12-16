import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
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
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  CHART_AXIS,
  CHART_GRID,
  CHART_TOOLTIP,
  InsightCard,
} from '@/components/charts/insight-card'

const earningsTrend = [
  { week: 'W1', etb: 3200 },
  { week: 'W2', etb: 4100 },
  { week: 'W3', etb: 3800 },
  { week: 'W4', etb: 5200 },
  { week: 'W5', etb: 4700 },
  { week: 'W6', etb: 5900 },
  { week: 'W7', etb: 6100 },
  { week: 'W8', etb: 6500 },
]

const lessonsPerWeek = [
  { week: 'W1', lessons: 5 },
  { week: 'W2', lessons: 6 },
  { week: 'W3', lessons: 6 },
  { week: 'W4', lessons: 8 },
  { week: 'W5', lessons: 7 },
  { week: 'W6', lessons: 9 },
  { week: 'W7', lessons: 10 },
  { week: 'W8', lessons: 12 },
]

const lessons = [
  ['Hana', 'Mathematics', '15 Dec', 'Confirmed', 'bg-[#dff4e8] text-success'],
  [
    'Mimi',
    'English',
    '18 Dec',
    'Awaiting payment',
    'bg-[#fff1cf] text-warning',
  ],
  ['Miki', 'Guitar', '12 Dec', 'Completed', 'bg-muted text-muted-foreground'],
]

const submissions = [
  ['Hana · Worksheet 3', 'Due today'],
  ['Miki · Worksheet 2', 'Due Friday'],
  ['Mimi · Reading log', 'Submitted · review'],
]

export function TeacherDashboard({ name }: { name: string }) {
  return (
    <>
      <header className='border-b bg-background/90 px-6 py-5 backdrop-blur lg:px-10'>
        <div className='flex items-center justify-between gap-4'>
          <div>
            <p className='text-sm font-semibold text-teal'>Teacher dashboard</p>
            <h1 className='mt-1 text-2xl font-semibold tracking-tight'>
              Welcome back, {name}
            </h1>
          </div>
          <Button
            asChild
            className='rounded-full bg-primary hover:bg-primary/90'
          >
            <Link to='/tasks'>
              Open tasks <ArrowRight className='ms-2 size-4' />
            </Link>
          </Button>
        </div>
      </header>
      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='grid gap-4 sm:grid-cols-3'>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#e9edff] text-primary'>
                <Clock3 className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Lessons this week
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  12{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    3 today
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#dff4e8] text-success'>
                <Users className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>Active students</p>
                <p className='mt-1 text-2xl font-semibold'>
                  8{' '}
                  <span className='text-sm font-normal text-success'>
                    2 new this month
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#fff1cf] text-warning'>
                <Star className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>Average rating</p>
                <p className='mt-1 text-2xl font-semibold'>
                  4.9{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    from 26 reviews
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
                    <p className='text-sm opacity-80'>Next lesson to teach</p>
                    <h2 className='mt-2 text-2xl font-semibold'>
                      Mathematics, Grade 8
                    </h2>
                    <p className='mt-1 text-sm opacity-80'>
                      Student Hana · Today 4:00 PM
                    </p>
                  </div>
                  <span className='rounded-full bg-white/15 px-3 py-1 text-xs font-medium'>
                    Confirmed
                  </span>
                </div>
                <div className='mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4'>
                  <span className='flex items-center gap-2 text-sm'>
                    <Clock3 className='size-4' /> 60 minutes · Online
                  </span>
                  <Button variant='secondary' className='rounded-full'>
                    <Link to='/learn'>Start class</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Upcoming lessons</CardTitle>
              </CardHeader>
              <CardContent>
                <div className='overflow-x-auto'>
                  <table className='w-full text-left text-sm'>
                    <thead className='text-muted-foreground'>
                      <tr>
                        <th className='pb-3 font-medium'>Student</th>
                        <th className='pb-3 font-medium'>Subject</th>
                        <th className='pb-3 font-medium'>Date</th>
                        <th className='pb-3 font-medium'>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lessons.map(
                        ([student, subject, date, status, statusClass]) => (
                          <tr key={`${student}-${date}`} className='border-t'>
                            <td className='py-3 font-medium'>{student}</td>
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
                <CardTitle>Today's schedule</CardTitle>
                <p className='text-sm text-muted-foreground'>
                  Your lessons for today and where they happen.
                </p>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='flex items-start gap-3 rounded-xl border p-3'>
                  <span className='grid size-9 place-items-center rounded-xl bg-[#e9edff] text-primary'>
                    <Video className='size-4' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='font-medium'>Mathematics with Hana</p>
                    <p className='text-sm text-muted-foreground'>
                      Today · 4:00 PM · Online
                    </p>
                    <p className='mt-1 text-xs text-success'>
                      Parent has the join link
                    </p>
                  </div>
                </div>
                <div className='flex items-start gap-3 rounded-xl border p-3'>
                  <span className='grid size-9 place-items-center rounded-xl bg-[#fff1cf] text-warning'>
                    <MapPin className='size-4' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='font-medium'>English with Mimi</p>
                    <p className='text-sm text-muted-foreground'>
                      Today · 6:00 PM · Addis Ababa
                    </p>
                    <p className='mt-1 text-xs text-muted-foreground'>
                      Verify your identity on arrival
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
                  <CheckCircle2 className='size-5 text-teal' /> Earnings
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>Paid this month</span>
                  <span className='font-semibold'>ETB 4,200</span>
                </div>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>
                    Awaiting verification
                  </span>
                  <span className='font-medium text-warning'>ETB 800</span>
                </div>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>
                    Ride claims covered
                  </span>
                  <span className='font-medium text-success'>ETB 350</span>
                </div>
                <Button
                  asChild
                  variant='outline'
                  className='mt-2 w-full rounded-full'
                >
                  <Link to='/help-center'>Payout help</Link>
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <ClipboardList className='size-5 text-primary' /> Homework to
                  review
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                {submissions.map(([task, state]) => (
                  <div
                    key={task}
                    className='flex items-center justify-between gap-3 rounded-xl border p-3 text-sm'
                  >
                    <span className='font-medium'>{task}</span>
                    <span className='text-muted-foreground'>{state}</span>
                  </div>
                ))}
                <Button
                  asChild
                  variant='outline'
                  className='w-full rounded-full'
                >
                  <Link to='/tasks'>Open tasks</Link>
                </Button>
              </CardContent>
            </Card>
            <Card className='bg-[#faf9f5]'>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Star className='size-5 text-warning' /> New feedback
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  “Dawit explains fractions clearly and sends the worksheet
                  before class.” — parent of Hana, 2 days ago
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>Teaching safely</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                Keep your identity verified for in-person lessons, make sure an
                adult is nearby for child accounts, and never record a lesson
                without consent.
              </p>
            </div>
          </CardContent>
        </Card>
        <section aria-label='Insights' className='grid gap-4 lg:grid-cols-2'>
          <InsightCard
            title='Weekly earnings'
            description='Cleared payout amounts over 8 weeks (ETB)'
          >
            <ResponsiveContainer width='100%' height='100%'>
              <AreaChart data={earningsTrend}>
                <defs>
                  <linearGradient id='earn' x1='0' y1='0' x2='0' y2='1'>
                    <stop
                      offset='50%'
                      stopColor='var(--primary)'
                      stopOpacity={0.35}
                    />
                    <stop
                      offset='100%'
                      stopColor='var(--primary)'
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey='week' {...CHART_AXIS} />
                <YAxis {...CHART_AXIS} width={44} />
                <Tooltip {...CHART_TOOLTIP} />
                <Area
                  type='monotone'
                  dataKey='etb'
                  name='ETB'
                  stroke='var(--primary)'
                  strokeWidth={2}
                  fill='url(#earn)'
                />
              </AreaChart>
            </ResponsiveContainer>
          </InsightCard>
          <InsightCard
            title='Lessons per week'
            description='Delivered lessons — target is 8 per week'
          >
            <ResponsiveContainer width='100%' height='100%'>
              <BarChart data={lessonsPerWeek}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey='week' {...CHART_AXIS} />
                <YAxis {...CHART_AXIS} width={30} />
                <Tooltip {...CHART_TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
                <Bar
                  dataKey='lessons'
                  name='Lessons'
                  fill='var(--teal)'
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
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
