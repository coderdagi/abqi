import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  MapPin,
  Megaphone,
  ShieldCheck,
  Star,
  Users,
  Video,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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
import {
  LessonHero,
  ListRow,
  NoteCard,
  StatusBadge,
} from '@/components/dashboard/cards'
import { PageHeader } from '@/components/dashboard/page-header'
import { StatTile } from '@/components/dashboard/stat-tile'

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
  ['Hana', 'Mathematics', '15 Dec', 'Confirmed', 'success'],
  ['Mimi', 'English', '18 Dec', 'Awaiting payment', 'warning'],
  ['Miki', 'Guitar', '12 Dec', 'Completed', 'muted'],
] as const

const submissions = [
  ['Hana · Worksheet 3', 'Due today', 'warning'],
  ['Miki · Worksheet 2', 'Due Friday', 'muted'],
  ['Mimi · Reading log', 'Submitted · review', 'success'],
] as const

export function TeacherDashboard({ name }: { name: string }) {
  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      <PageHeader
        art='teaching'
        eyebrow='Teacher dashboard'
        title={
          <>
            Good to see you, {name}{' '}
            <span className='animate-float-slow inline-block'>🎓</span>
          </>
        }
        description='Three lessons today, two worksheets to review, and one payout clearing this week.'
        actions={
          <>
            <Button asChild variant='outline'>
              <Link to='/schedule'>Open schedule</Link>
            </Button>
            <Button asChild variant='soft'>
              <Link to='/needs' className='gap-1.5'>
                <Megaphone className='size-4' /> Student needs
              </Link>
            </Button>
            <Button asChild variant='brand'>
              <Link to='/requests'>
                View requests <ArrowRight className='size-4' />
              </Link>
            </Button>
          </>
        }
      />

      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        <StatTile
          tint='mint'
          icon={Wallet}
          label='Paid this month'
          value={
            <>
              <span className='text-base font-medium'>ETB</span> 4,200
            </>
          }
          hint='Next payout Friday'
        />
        <StatTile
          tint='butter'
          icon={Clock3}
          label='Awaiting verification'
          value={
            <>
              <span className='text-base font-medium'>ETB</span> 800
            </>
          }
          hint='Receipt checked within 12 hours'
        />
        <StatTile
          tint='lilac'
          icon={Users}
          label='Active students'
          value='9'
          hint='2 new this month'
        />
        <StatTile
          tint='peach'
          icon={Star}
          label='Lesson rating'
          value='4.9'
          hint='From 32 reviewed lessons'
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-[1.4fr_1fr]'>
        <div className='min-w-0 space-y-6'>
          <LessonHero
            kicker='Next lesson to teach'
            title='Mathematics · Grade 8'
            subtitle='Student Hana · Today, 4:00 PM'
            status='Confirmed'
            meta={
              <>
                <span className='flex items-center gap-2'>
                  <Clock3 className='size-4' /> 60 minutes
                </span>
                <span className='flex items-center gap-2'>
                  <Video className='size-4' /> Online
                </span>
                <span className='flex items-center gap-2'>
                  <CheckCircle2 className='size-4' /> Parent has the link
                </span>
              </>
            }
            action={
              <Button asChild variant='secondary' size='lg'>
                <Link to='/learn'>
                  Start class <ArrowUpRight className='size-4' />
                </Link>
              </Button>
            }
          />

          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle>Upcoming lessons</CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/lessons'>All lessons</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className='overflow-x-auto'>
                <table className='w-full text-left text-sm'>
                  <thead className='text-muted-foreground'>
                    <tr className='text-[0.65rem] tracking-[0.12em] uppercase'>
                      <th className='pb-3 font-semibold'>Student</th>
                      <th className='pb-3 font-semibold'>Subject</th>
                      <th className='pb-3 font-semibold'>Date</th>
                      <th className='pb-3 font-semibold'>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lessons.map(([student, subject, date, status, tone]) => (
                      <tr
                        key={`${student}-${date}`}
                        className='border-t border-border/60'
                      >
                        <td className='py-3 font-medium'>{student}</td>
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
              <CardTitle>Today&apos;s schedule</CardTitle>
              <p className='text-sm text-muted-foreground'>
                Your lessons for today and where they happen.
              </p>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              <ListRow
                icon={Video}
                title='Mathematics with Hana'
                meta='Today · 4:00 PM · Online'
                hint={
                  <span className='font-medium text-success'>
                    Parent has the join link
                  </span>
                }
              />
              <ListRow
                icon={MapPin}
                title='English with Mimi'
                meta='Today · 6:00 PM · Addis Ababa'
                hint='Verify your identity on arrival'
              />
            </CardContent>
          </Card>
        </div>

        <div className='min-w-0 space-y-6'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Wallet className='size-4 text-brand' /> Earnings
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <div className='flex items-center justify-between rounded-2xl bg-muted/45 px-3.5 py-3'>
                <span className='text-muted-foreground'>Paid this month</span>
                <span className='font-semibold'>ETB 4,200</span>
              </div>
              <div className='flex items-center justify-between rounded-2xl bg-muted/45 px-3.5 py-3'>
                <span className='text-muted-foreground'>
                  Awaiting verification
                </span>
                <span className='font-medium text-warning'>ETB 800</span>
              </div>
              <div className='flex items-center justify-between rounded-2xl bg-muted/45 px-3.5 py-3'>
                <span className='text-muted-foreground'>
                  Ride claims covered
                </span>
                <span className='font-medium text-success'>ETB 350</span>
              </div>
              <Button
                asChild
                variant='outline'
                size='sm'
                className='mt-1 w-full'
              >
                <Link to='/earnings'>Open earnings</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <ClipboardList className='size-4 text-brand' /> Homework to
                review
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2'>
              {submissions.map(([task, state, tone]) => (
                <div
                  key={task}
                  className='flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-3.5 py-3 text-sm'
                >
                  <span className='min-w-0 truncate font-medium'>{task}</span>
                  <StatusBadge tone={tone}>{state}</StatusBadge>
                </div>
              ))}
              <Button
                asChild
                variant='outline'
                size='sm'
                className='mt-1 w-full'
              >
                <Link to='/tasks'>Open tasks</Link>
              </Button>
            </CardContent>
          </Card>

          <NoteCard tint='peach' icon={Star} title='New feedback'>
            “Dawit explains fractions clearly and sends the worksheet before
            class.” — parent of Hana, 2 days ago
          </NoteCard>

          <NoteCard tint='mint' icon={ShieldCheck} title='Teaching safely'>
            Keep your identity verified for in-person lessons, make sure an
            adult is nearby for child accounts, and never record a lesson
            without consent.
          </NoteCard>
        </div>
      </div>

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
                    offset='0%'
                    stopColor='var(--chart-1)'
                    stopOpacity={0.35}
                  />
                  <stop
                    offset='100%'
                    stopColor='var(--chart-1)'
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
                stroke='var(--chart-1)'
                strokeWidth={2.5}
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
                fill='var(--chart-3)'
                radius={[999, 999, 6, 6]}
              />
            </BarChart>
          </ResponsiveContainer>
        </InsightCard>
      </section>

      <p className='pb-2 text-center text-xs text-muted-foreground'>
        Demo sample data — not your real figures yet
      </p>
    </main>
  )
}
