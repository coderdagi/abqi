import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
} from 'lucide-react'
import { progress, type ProgressSubject } from '@/lib/db'
import { useLiveState } from '@/lib/use-live'
import { LiveDataNotice } from '@/components/live-data-notice'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PageHero } from '@/components/dashboard/page-hero'

const stats = [
  {
    label: 'Lessons completed',
    value: '18',
    note: 'since Sep 2026',
    icon: GraduationCap,
    iconClass: 'bg-primary/10 text-primary',
  },
  {
    label: 'Attendance rate',
    value: '92%',
    note: '1 missed lesson',
    icon: CalendarDays,
    iconClass: 'text-success bg-tint-mint',
  },
  {
    label: 'Homework done',
    value: '14/16',
    note: '2 left this week',
    icon: BookOpen,
    iconClass: 'text-warning bg-tint-butter',
  },
]

function buildSubjects(list: ProgressSubject[]) {
  return list.map((subject) => {
    const barClassMap: Record<string, string> = {
      Mathematics: 'bg-primary',
      English: 'bg-teal',
      Guitar: 'bg-highlight',
    }
    const barClass = barClassMap[subject.subject] ?? 'bg-muted'
    return { name: subject.subject, percent: subject.percent, barClass }
  })
}

const recentLessons = [
  {
    id: 'l1',
    subject: 'Mathematics',
    date: '10 Dec 2026',
    attended: true,
    homework: 'Done',
  },
  {
    id: 'l2',
    subject: 'English',
    date: '8 Dec 2026',
    attended: true,
    homework: 'Done',
  },
  {
    id: 'l3',
    subject: 'Guitar',
    date: '5 Dec 2026',
    attended: false,
    homework: 'Not set',
  },
  {
    id: 'l4',
    subject: 'Mathematics',
    date: '3 Dec 2026',
    attended: true,
    homework: 'Done',
  },
  {
    id: 'l5',
    subject: 'English',
    date: '1 Dec 2026',
    attended: true,
    homework: 'Pending',
  },
]

export function ProgressPage() {
  // Live progress rows from the API, honest unavailable state when the API is not configured.
  const { data: liveProgress, status: liveStatus, retry: retryLive } =
    useLiveState<ProgressSubject[]>('/progress', progress)
  const subjects = buildSubjects(liveProgress)

  return (
    <>
      <PageHero art='learning'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            Progress
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            Your progress
          </h1>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <LiveDataNotice status={liveStatus} retry={retryLive} />
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {stats.map((stat) => (
            <Card key={stat.label}>
              <CardContent className='flex items-center gap-4 p-5'>
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-2xl ${stat.iconClass}`}
                >
                  <stat.icon className='size-5' />
                </span>
                <div className='min-w-0'>
                  <p className='text-sm text-muted-foreground'>{stat.label}</p>
                  <p className='mt-1 text-2xl font-semibold'>
                    {stat.value}{' '}
                    <span className='text-sm font-normal text-muted-foreground'>
                      {stat.note}
                    </span>
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>By subject</CardTitle>
          </CardHeader>
          <CardContent className='space-y-5'>
            {subjects.map((subject) => (
              <div key={subject.name}>
                <div className='flex items-center justify-between gap-3 text-sm'>
                  <span className='font-medium'>{subject.name}</span>
                  <span className='text-muted-foreground'>
                    {subject.percent}%
                  </span>
                </div>
                <div
                  className='mt-2 h-2 rounded-full bg-muted'
                  role='progressbar'
                  aria-valuenow={subject.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${subject.name} progress`}
                >
                  <div
                    className={`h-2 rounded-full ${subject.barClass}`}
                    style={{ width: `${subject.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <CheckCircle2 className='size-5 text-teal' /> Recent lessons
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className='overflow-x-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Subject</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Attended</TableHead>
                    <TableHead>Homework</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentLessons.map((lesson) => (
                    <TableRow key={lesson.id}>
                      <TableCell className='font-medium'>
                        {lesson.subject}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {lesson.date}
                      </TableCell>
                      <TableCell>
                        {lesson.attended ? (
                          <span className='text-success' aria-label='Attended'>
                            ✓
                          </span>
                        ) : (
                          <span
                            className='text-muted-foreground'
                            aria-label='Missed'
                          >
                            ✗
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {lesson.homework}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Demo sample data — not your real figures yet
        </p>
      </main>
    </>
  )
}
