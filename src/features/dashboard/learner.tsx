import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  MapPin,
  Megaphone,
  ShieldCheck,
  Sparkles,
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
import {
  ListRow,
  LessonHero,
  NoteCard,
  StatusBadge,
  SubjectCard,
} from '@/components/dashboard/cards'
import { PageHeader } from '@/components/dashboard/page-header'
import { ProgressRing } from '@/components/dashboard/progress-ring'
import { StatTile } from '@/components/dashboard/stat-tile'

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

const subjects = [
  {
    title: 'Mathematics',
    meta: 'Dawit B. · Grade 8',
    progress: 72,
    cover: '/images/brand/subject-math.webp',
    tint: 'lilac',
    badge: '72%',
  },
  {
    title: 'English',
    meta: 'Sara M. · Grade 8',
    progress: 58,
    cover: '/images/brand/subject-english.webp',
    tint: 'peach',
    badge: '58%',
  },
  {
    title: 'Guitar',
    meta: 'Yonas T. · Beginner',
    progress: 35,
    cover: '/images/brand/subject-music.webp',
    tint: 'butter',
    badge: '35%',
  },
] as const

const bookings = [
  ['Dawit', 'Mathematics', '15 Dec', 'Confirmed', 'success'],
  ['Sara', 'English', '18 Dec', 'Checking payment', 'warning'],
  ['Yonas', 'Guitar', '12 Dec', 'Completed', 'muted'],
] as const

export function LearnerDashboard({ name }: { name: string }) {
  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      <PageHeader
        art='learning'
        eyebrow='Learner dashboard'
        title={
          <>
            Welcome back, {name}{' '}
            <span className='animate-float-slow inline-block'>👋</span>
          </>
        }
        description='Two lessons this week and one worksheet due Friday. Small steps, steady progress.'
        actions={
          <>
            <Button asChild variant='outline'>
              <Link to='/lessons'>My lessons</Link>
            </Button>
            <Button asChild variant='brand'>
              <Link to='/teachers'>
                Find a teacher <ArrowRight className='size-4' />
              </Link>
            </Button>
            <Button asChild variant='soft'>
              <Link to='/needs' className='gap-1.5'>
                <Megaphone className='size-4' /> Post a request
              </Link>
            </Button>
          </>
        }
      />

      <div className='grid gap-3 sm:grid-cols-3'>
        <StatTile
          tint='lilac'
          icon={CalendarDays}
          label='Lessons this month'
          value={
            <>
              2{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                coming up
              </span>
            </>
          }
          hint='Next one starts today at 4:00 PM'
        />
        <StatTile
          tint='mint'
          icon={CheckCircle2}
          label='Attendance'
          value={
            <>
              92%{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                this month
              </span>
            </>
          }
          hint='Up 4% from November'
        />
        <StatTile
          tint='butter'
          icon={BookOpenCheck}
          label='Homework done'
          value={
            <>
              6 / 7{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                done
              </span>
            </>
          }
          hint='1 worksheet due Friday'
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-[1.4fr_1fr]'>
        <div className='min-w-0 space-y-6'>
          <LessonHero
            kicker='Next lesson'
            title='Mathematics · Grade 8'
            subtitle='Teacher Dawit · Today, 4:00 PM'
            status='Confirmed'
            image='/images/brand/hero-learner.webp'
            meta={
              <>
                <span className='flex items-center gap-2'>
                  <Clock3 className='size-4' /> 60 minutes
                </span>
                <span className='flex items-center gap-2'>
                  <Video className='size-4' /> Online
                </span>
                <span className='flex items-center gap-2'>
                  <CheckCircle2 className='size-4' /> Payment confirmed
                </span>
              </>
            }
            action={
              <Button asChild variant='secondary' size='lg'>
                <Link to='/learn'>
                  Join class <ArrowUpRight className='size-4' />
                </Link>
              </Button>
            }
          />

          <section className='space-y-3'>
            <div className='flex items-end justify-between gap-3'>
              <div>
                <h2 className='font-display text-xl font-semibold tracking-tight'>
                  Your subjects
                </h2>
                <p className='text-sm text-muted-foreground'>
                  Mastery is updated after every lesson.
                </p>
              </div>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/progress'>View all</Link>
              </Button>
            </div>
            <div className='grid gap-3 sm:grid-cols-3'>
              {subjects.map((subject) => (
                <SubjectCard
                  key={subject.title}
                  title={subject.title}
                  meta={subject.meta}
                  progress={subject.progress}
                  cover={subject.cover}
                  tint={subject.tint}
                  badge={subject.badge}
                />
              ))}
            </div>
          </section>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle>Recent bookings</CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/bookings'>All bookings</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className='overflow-x-auto'>
                <table className='w-full text-left text-sm'>
                  <thead className='text-muted-foreground'>
                    <tr className='text-[0.65rem] tracking-[0.12em] uppercase'>
                      <th className='pb-3 font-semibold'>Teacher</th>
                      <th className='pb-3 font-semibold'>Subject</th>
                      <th className='pb-3 font-semibold'>Date</th>
                      <th className='pb-3 font-semibold'>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map(([teacher, subject, date, status, tone]) => (
                      <tr
                        key={`${teacher}-${date}`}
                        className='border-t border-border/60'
                      >
                        <td className='py-3 font-medium'>{teacher}</td>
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
              <CardTitle>My schedule</CardTitle>
              <p className='text-sm text-muted-foreground'>
                Your next two lessons and how to prepare.
              </p>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              <ListRow
                icon={Video}
                title='Mathematics with Dawit'
                meta='Today · 4:00 PM · Online'
                hint={
                  <span className='font-medium text-success'>
                    Payment confirmed · join link ready
                  </span>
                }
              />
              <ListRow
                icon={MapPin}
                title='English with Sara'
                meta='18 Dec · 3:30 PM · Addis Ababa'
                hint='Agreed area is shown after confirmation'
              />
            </CardContent>
          </Card>
        </div>

        <div className='min-w-0 space-y-6'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <CardTitle className='flex items-center gap-2'>
                <Sparkles className='size-4 text-brand' /> Progress
              </CardTitle>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/progress'>Details</Link>
              </Button>
            </CardHeader>
            <CardContent className='space-y-4'>
              <ProgressRing
                value={72}
                size={84}
                label='Mathematics'
                caption='Fractions and decimals · strong'
              />
              <ProgressRing
                value={58}
                size={84}
                color='var(--teal)'
                label='English'
                caption='Reading comprehension'
              />
              <ProgressRing
                value={35}
                size={84}
                color='var(--warning)'
                label='Guitar'
                caption='Chords in C major'
              />
            </CardContent>
          </Card>

          <NoteCard
            tint='butter'
            icon={BookOpenCheck}
            title='Keep your momentum'
            action={
              <Button asChild variant='outline' size='sm'>
                <Link to='/learn'>
                  Open materials <FileText className='size-4' />
                </Link>
              </Button>
            }
          >
            Your next worksheet is ready. Fifteen focused minutes today makes
            tomorrow's lesson much easier.
          </NoteCard>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Star className='size-4 text-warning' /> Feedback
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className='text-sm leading-6 text-muted-foreground'>
                Rate your completed lesson or report a problem so Abqi can
                follow up within 48 hours.
              </p>
              <Button asChild variant='outline' size='sm' className='mt-4'>
                <Link to='/learn'>Review last lesson</Link>
              </Button>
            </CardContent>
          </Card>

          <NoteCard tint='mint' icon={ShieldCheck} title='Learning safety'>
            For a child account a parent receives every class link and an adult
            stays nearby. Lessons are never recorded without consent.
          </NoteCard>
        </div>
      </div>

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
              <Line
                type='monotone'
                dataKey='guitar'
                name='Guitar'
                stroke='var(--chart-4)'
                strokeWidth={2.5}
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
                fill='var(--chart-2)'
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
