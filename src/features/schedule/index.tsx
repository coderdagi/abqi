import { CalendarDays, Clock3 } from 'lucide-react'
import { demoOnlyAction } from '@/lib/mutate'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageHero } from '@/components/dashboard/page-hero'

type LessonChip = {
  label: string
  tone: 'primary' | 'teal'
}

const week: { day: string; lessons: LessonChip[] }[] = [
  {
    day: 'Mon',
    lessons: [
      { label: '4:00 PM · Hana · Math', tone: 'primary' },
      { label: '6:00 PM · Mimi · English', tone: 'teal' },
    ],
  },
  {
    day: 'Tue',
    lessons: [
      { label: '5:00 PM · Miki · Guitar', tone: 'teal' },
      { label: '7:00 PM · Sara · Science', tone: 'primary' },
    ],
  },
  {
    day: 'Wed',
    lessons: [
      { label: '4:00 PM · Hana · Math', tone: 'primary' },
      { label: '6:00 PM · Mimi · English', tone: 'teal' },
    ],
  },
  {
    day: 'Thu',
    lessons: [
      { label: '3:30 PM · Miki · Guitar', tone: 'teal' },
      { label: '5:00 PM · Dawit · Math', tone: 'primary' },
    ],
  },
  {
    day: 'Fri',
    lessons: [
      { label: '4:00 PM · Hana · Math', tone: 'primary' },
      { label: '6:00 PM · Sara · Science', tone: 'teal' },
    ],
  },
  {
    day: 'Sat',
    lessons: [
      { label: '10:00 AM · Mimi · English', tone: 'teal' },
      { label: '2:00 PM · Miki · Guitar', tone: 'primary' },
    ],
  },
  {
    day: 'Sun',
    lessons: [
      { label: '11:00 AM · Hana · Math', tone: 'primary' },
      { label: '4:00 PM · Dawit · Math', tone: 'teal' },
    ],
  },
]

const freeTimes = [
  { day: 'Monday', range: '3:00 PM – 7:00 PM' },
  { day: 'Wednesday', range: '4:00 PM – 8:00 PM' },
  { day: 'Friday', range: '2:00 PM – 6:00 PM' },
  { day: 'Saturday', range: '9:00 AM – 1:00 PM' },
]

const blockedDates = ['24 Dec', '25 Dec']

export function SchedulePage() {
  return (
    <>
      <PageHero art='teaching'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Teaching
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Schedule
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Weekly free times, blocked dates and your lessons.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <Card>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <CalendarDays className='size-5 text-primary' /> This week
            </CardTitle>
            <p className='text-sm text-muted-foreground'>
              Scroll sideways to see the whole week.
            </p>
          </CardHeader>
          <CardContent>
            <div className='overflow-x-auto'>
              <div className='flex min-w-max gap-2'>
                {week.map((day) => (
                  <div
                    key={day.day}
                    className='flex min-w-24 flex-1 flex-col gap-2 rounded-xl border p-2'
                  >
                    <p className='text-center text-xs font-semibold text-muted-foreground'>
                      {day.day}
                    </p>
                    {day.lessons.map((lesson) => (
                      <span
                        key={lesson.label}
                        className={cn(
                          'rounded-lg px-2 py-1.5 text-xs font-medium',
                          lesson.tone === 'primary'
                            ? 'bg-primary/10 text-primary'
                            : 'bg-teal/10 text-teal'
                        )}
                      >
                        {lesson.label}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className='grid gap-6 sm:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Clock3 className='size-5 text-teal' /> Weekly free times
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                When learners can book you.
              </p>
            </CardHeader>
            <CardContent className='space-y-2'>
              {freeTimes.map((slot) => (
                <div
                  key={slot.day}
                  className='flex items-center justify-between gap-3 rounded-xl border p-3 text-sm'
                >
                  <span className='font-medium'>{slot.day}</span>
                  <span className='text-muted-foreground'>{slot.range}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <CalendarDays className='size-5 text-warning' /> Blocked dates
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                No lessons can be booked on these days.
              </p>
            </CardHeader>
            <CardContent className='space-y-4'>
              <div className='flex flex-wrap gap-2'>
                {blockedDates.map((date) => (
                  <Badge
                    key={date}
                    variant='outline'
                    className='bg-tint-butter font-medium text-warning'
                  >
                    {date}
                  </Badge>
                ))}
              </div>
              <Button
                variant='outline'
                onClick={() => demoOnlyAction('Blocked date added')}
              >
                Add blocked date
              </Button>
            </CardContent>
          </Card>
        </div>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Demo sample data — not your real figures yet
        </p>
      </main>
    </>
  )
}
