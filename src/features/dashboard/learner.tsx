import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Star,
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
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  CHART_AXIS,
  CHART_GRID,
  CHART_TOOLTIP,
  InsightCard,
} from '@/components/charts/insight-card'

const progressTrend = [
  { week: 'W1', math: 54, english: 46, guitar: 20 },
  { week: 'W2', math: 58, english: 48, guitar: 24 },
  { week: 'W3', math: 61, english: 50, guitar: 27 },
  { week: 'W4', math: 65, english: 53, guitar: 29 },
  { week: 'W5', math: 68, english: 56, guitar: 33 },
  { week: 'W6', math: 72, english: 58, guitar: 35 },
]

const minutesStudied = [
  { week: 'W1', min: 120 },
  { week: 'W2', min: 150 },
  { week: 'W3', min: 135 },
  { week: 'W4', min: 190 },
  { week: 'W5', min: 175 },
  { week: 'W6', min: 210 },
]

const progress = [
  ['Mathematics', '72%', 'bg-primary'],
  ['English', '58%', 'bg-teal'],
  ['Guitar', '35%', 'bg-highlight'],
]

const bookings = [
  ['Dawit', 'Mathematics', '15 Dec', 'Confirmed', 'bg-[#dff4e8] text-success'],
  [
    'Sara',
    'English',
    '18 Dec',
    'Checking payment',
    'bg-[#fff1cf] text-warning',
  ],
  ['Yonas', 'Guitar', '12 Dec', 'Completed', 'bg-muted text-muted-foreground'],
]

export function LearnerDashboard({ name }: { name: string }) {
  return (
    <>
      <header className='border-b bg-background/90 px-6 py-5 backdrop-blur lg:px-10'>
        <div className='flex items-center justify-between gap-4'>
          <div>
            <p className='text-sm font-semibold text-teal'>Learner dashboard</p>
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
                <CalendarDays className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Lessons this month
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  2{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    coming up
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#dff4e8] text-success'>
                <CheckCircle2 className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>Attendance</p>
                <p className='mt-1 text-2xl font-semibold'>
                  92%{' '}
                  <span className='text-sm font-normal text-success'>
                    up this month
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#fff1cf] text-warning'>
                <BookOpenCheck className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>Homework done</p>
                <p className='mt-1 text-2xl font-semibold'>
                  6 / 7{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    1 due Friday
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
                    <p className='text-sm opacity-80'>Next lesson</p>
                    <h2 className='mt-2 text-2xl font-semibold'>
                      Mathematics, Grade 8
                    </h2>
                    <p className='mt-1 text-sm opacity-80'>
                      Teacher Dawit · Today 4:00 PM
                    </p>
                  </div>
                  <span className='rounded-full bg-white/15 px-3 py-1 text-xs font-medium'>
                    Confirmed
                  </span>
                </div>
                <div className='mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4'>
                  <span className='flex items-center gap-2 text-sm'>
                    <Clock3 className='size-4' /> 60 minutes
                  </span>
                  <Button variant='secondary' className='rounded-full'>
                    <Link to='/learn'>Join class</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Recent bookings</CardTitle>
              </CardHeader>
              <CardContent>
                <div className='overflow-x-auto'>
                  <table className='w-full text-left text-sm'>
                    <thead className='text-muted-foreground'>
                      <tr>
                        <th className='pb-3 font-medium'>Teacher</th>
                        <th className='pb-3 font-medium'>Subject</th>
                        <th className='pb-3 font-medium'>Date</th>
                        <th className='pb-3 font-medium'>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookings.map(
                        ([teacher, subject, date, status, statusClass]) => (
                          <tr key={`${teacher}-${date}`} className='border-t'>
                            <td className='py-3 font-medium'>{teacher}</td>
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
                <CardTitle>My schedule</CardTitle>
                <p className='text-sm text-muted-foreground'>
                  Your next two lessons and how to prepare.
                </p>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='flex items-start gap-3 rounded-xl border p-3'>
                  <span className='grid size-9 place-items-center rounded-xl bg-[#e9edff] text-primary'>
                    <Video className='size-4' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='font-medium'>Mathematics with Dawit</p>
                    <p className='text-sm text-muted-foreground'>
                      Today · 4:00 PM · Online
                    </p>
                    <p className='mt-1 text-xs text-success'>
                      Payment confirmed · Join link ready
                    </p>
                  </div>
                </div>
                <div className='flex items-start gap-3 rounded-xl border p-3'>
                  <span className='grid size-9 place-items-center rounded-xl bg-[#fff1cf] text-warning'>
                    <MapPin className='size-4' />
                  </span>
                  <div className='min-w-0 flex-1'>
                    <p className='font-medium'>English with Sara</p>
                    <p className='text-sm text-muted-foreground'>
                      18 Dec · 3:30 PM · Addis Ababa
                    </p>
                    <p className='mt-1 text-xs text-muted-foreground'>
                      Agreed area shown after confirmation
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
                  <GraduationCap className='size-5 text-teal' /> Progress
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-5'>
                {progress.map(([subject, value, color]) => (
                  <div key={subject}>
                    <div className='mb-2 flex items-center justify-between text-sm'>
                      <span className='font-medium'>{subject}</span>
                      <span className='text-muted-foreground'>{value}</span>
                    </div>
                    <div className='h-2 rounded-full bg-muted'>
                      <div
                        className={`h-full rounded-full ${color}`}
                        style={{ width: value }}
                      />
                    </div>
                  </div>
                ))}
                <Button
                  asChild
                  variant='outline'
                  className='mt-2 w-full rounded-full'
                >
                  <Link to='/learn'>View learning plan</Link>
                </Button>
              </CardContent>
            </Card>
            <Card className='bg-[#faf9f5]'>
              <CardHeader>
                <CardTitle>Keep your momentum</CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  Your next worksheet is ready. Small, steady practice makes the
                  next lesson easier.
                </p>
                <div className='mt-4 flex flex-wrap gap-2'>
                  <Button asChild variant='outline' className='rounded-full'>
                    <Link to='/learn'>
                      <BookOpenCheck className='me-2 size-4' /> Open materials
                    </Link>
                  </Button>
                  <Button asChild variant='ghost' className='rounded-full'>
                    <Link to='/learn'>
                      <FileText className='me-2 size-4' /> Read notes
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Star className='size-5 text-warning' /> Feedback
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  Rate your completed lesson or report a problem so Abki can
                  follow up.
                </p>
                <Button asChild variant='outline' className='mt-4 rounded-full'>
                  <Link to='/learn'>Review last lesson</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>Learning safety reminder</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                For a child account, a parent receives the class link and an
                adult stays nearby. Lessons are not recorded without consent,
                and teacher contact stays visible to the parent.
              </p>
            </div>
          </CardContent>
        </Card>
        <section aria-label='Insights' className='grid gap-4 lg:grid-cols-2'>
          <InsightCard
            title='Progress trend'
            description='Average mastery per subject over 6 weeks (%)'
          >
            <ResponsiveContainer width='100%' height='100%'>
              <LineChart data={progressTrend}>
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
                <Line
                  type='monotone'
                  dataKey='guitar'
                  name='Guitar'
                  stroke='var(--highlight)'
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </InsightCard>
          <InsightCard
            title='Minutes studied per week'
            description='Focused study time across all subjects'
          >
            <ResponsiveContainer width='100%' height='100%'>
              <BarChart data={minutesStudied}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey='week' {...CHART_AXIS} />
                <YAxis {...CHART_AXIS} width={34} />
                <Tooltip {...CHART_TOOLTIP} cursor={{ fill: 'var(--muted)' }} />
                <Bar
                  dataKey='min'
                  name='Minutes'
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
