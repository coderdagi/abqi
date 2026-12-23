import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  Lock,
  MapPin,
  PlayCircle,
  ShieldCheck,
  Star,
  UserCheck,
  Video,
  Wifi,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ProgressRing } from '@/components/dashboard/progress-ring'

const lessons = [
  {
    title: 'Whole numbers',
    meta: 'Lesson 1 · 45 min · completed',
    state: 'done' as const,
    tint: 'bg-tint-mint',
  },
  {
    title: 'Fractions',
    meta: 'Lesson 2 · 45 min · completed',
    state: 'done' as const,
    tint: 'bg-tint-mint',
  },
  {
    title: 'Linear equations',
    meta: 'Lesson 3 · in progress · worksheet 3',
    state: 'current' as const,
    tint: 'bg-tint-lilac',
  },
  {
    title: 'Geometry',
    meta: 'Lesson 4 · unlocks after worksheet 3',
    state: 'locked' as const,
    tint: 'bg-muted',
  },
]

export function LearningPreview() {
  return (
    <div className='min-h-svh bg-background'>
      <div className='mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8'>
        <Link
          to='/dashboard'
          className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft transition-colors hover:text-foreground'
        >
          <ArrowLeft className='size-4' /> Back to dashboard
        </Link>

        <div className='mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              <span className='size-1.5 rounded-full bg-brand' /> My course
            </p>
            <h1 className='mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl'>
              Linear equations
            </h1>
            <p className='mt-2 text-sm text-muted-foreground'>
              Mathematics · Grade 8 · Teacher Dawit
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='inline-flex items-center gap-2 rounded-full bg-tint-mint px-3 py-2 text-xs font-semibold text-success'>
              <Check className='size-3.5' /> Payment confirmed
            </span>
            <Button className='rounded-full'>
              <PlayCircle className='me-2 size-4' /> Join live class
            </Button>
          </div>
        </div>

        <div className='mt-7 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]'>
          {/* Learning plan timeline */}
          <section className='space-y-4'>
            <div className='flex items-end justify-between gap-3'>
              <div>
                <h2 className='font-display text-xl font-semibold tracking-tight'>
                  Learning plan
                </h2>
                <p className='text-sm text-muted-foreground'>
                  Two of four lessons finished — keep the rhythm going.
                </p>
              </div>
              <span className='rounded-full border border-border/70 bg-card px-3 py-1 text-xs font-medium text-muted-foreground'>
                50% complete
              </span>
            </div>

            <ol className='relative space-y-3 ps-7'>
              <span
                aria-hidden
                className='absolute inset-y-5 start-[0.4375rem] w-[3px] rounded-full dotted-rail'
              />
              {lessons.map((lesson, index) => (
                <li key={lesson.title} className='relative'>
                  <span
                    aria-hidden
                    className={`absolute -start-7 top-7 grid size-4 place-items-center rounded-full ring-4 ring-background ${
                      lesson.state === 'done'
                        ? 'bg-success text-white'
                        : lesson.state === 'current'
                          ? 'bg-brand text-white'
                          : 'bg-border'
                    }`}
                  >
                    {lesson.state === 'done' ? (
                      <Check className='size-2.5' />
                    ) : null}
                  </span>
                  <div className={`rounded-[1.5rem] p-5 ${lesson.tint}`}>
                    <div className='flex items-start justify-between gap-3'>
                      <div className='min-w-0'>
                        <p className='text-xs font-semibold tracking-[0.12em] text-on-tint-muted uppercase'>
                          Lesson {index + 1}
                        </p>
                        <h3 className='mt-1 font-display text-lg font-semibold text-on-tint'>
                          {lesson.title}
                        </h3>
                        <p className='mt-1 text-sm text-on-tint-muted'>
                          {lesson.meta}
                        </p>
                      </div>
                      <span className='grid size-10 shrink-0 place-items-center rounded-full bg-white/50 text-on-tint dark:bg-white/10'>
                        {lesson.state === 'done' ? (
                          <Check className='size-4' />
                        ) : lesson.state === 'current' ? (
                          <PlayCircle className='size-4' />
                        ) : (
                          <Lock className='size-4' />
                        )}
                      </span>
                    </div>
                    {lesson.state === 'current' ? (
                      <div className='mt-4'>
                        <div className='h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15'>
                          <div className='h-full w-1/2 rounded-full bg-on-tint/70' />
                        </div>
                        <p className='mt-2 text-xs text-on-tint-muted'>
                          Halfway through · worksheet 3 due Friday
                        </p>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Side rail */}
          <div className='space-y-4'>
            <Card>
              <CardHeader>
                <CardTitle>Course progress</CardTitle>
              </CardHeader>
              <CardContent>
                <ProgressRing
                  value={50}
                  size={96}
                  label='Linear equations'
                  caption='2 of 4 lessons completed'
                />
              </CardContent>
            </Card>

            <div className='rounded-[1.5rem] bg-tint-butter p-5 text-on-tint shadow-soft'>
              <p className='flex items-center gap-2 font-display text-[1rem] font-semibold'>
                <FileText className='size-4' /> Worksheet 3
              </p>
              <p className='mt-2 text-sm leading-6 text-on-tint-muted'>
                Keep both sides equal. Undo addition first, then multiplication.
              </p>
              <p className='mt-4 font-display text-2xl font-semibold'>
                2x + 5 = 13
              </p>
              <Button variant='outline' size='sm' className='mt-4'>
                <Check className='me-2 size-4' /> Check answer
              </Button>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Teacher notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  Good work on fractions. Practise moving terms across.
                </p>
                <Button variant='outline' size='sm' className='mt-4'>
                  <Download className='me-2 size-4' /> Download worksheet
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <Star className='size-4 text-warning' /> Rate your lesson
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className='text-sm leading-6 text-muted-foreground'>
                  After a completed lesson, rate your teacher or report a
                  problem within 48 hours.
                </p>
                <Button variant='outline' size='sm' className='mt-4'>
                  Leave feedback
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className='mt-6 grid gap-4 md:grid-cols-2'>
          <div className='rounded-[1.5rem] bg-tint-sky p-5 text-on-tint'>
            <p className='flex items-center gap-2 font-display text-base font-semibold'>
              <Video className='size-4' /> Online lesson
            </p>
            <p className='mt-1 text-sm text-on-tint-muted'>
              Join through the confirmed Zoom or Meet link.
            </p>
            <div className='mt-4 space-y-3 text-sm text-on-tint-muted'>
              <div className='flex items-start gap-2'>
                <Wifi className='mt-0.5 size-4 shrink-0' /> Before class: test
                sound, camera and internet.
              </div>
              <div className='flex items-start gap-2'>
                <FileText className='mt-0.5 size-4 shrink-0' /> If your internet
                is weak, turn off the camera and use the worksheet.
              </div>
              <p className='rounded-2xl bg-white/50 p-3 text-xs dark:bg-white/10'>
                Screen sharing and whiteboard tools are provided by the meeting
                service, not built into Abqi.
              </p>
            </div>
          </div>

          <div className='rounded-[1.5rem] bg-tint-peach p-5 text-on-tint'>
            <p className='flex items-center gap-2 font-display text-base font-semibold'>
              <MapPin className='size-4' /> In-person lesson
            </p>
            <p className='mt-1 text-sm text-on-tint-muted'>
              Use the agreed place and time shown on your booking.
            </p>
            <div className='mt-4 space-y-3 text-sm text-on-tint-muted'>
              <div className='flex items-center gap-2'>
                <UserCheck className='size-4 shrink-0' />
                <span>
                  <strong className='text-on-tint'>Dawit Bekele</strong> ·{' '}
                  <span className='font-medium text-success'>
                    Check verification status on the teacher profile
                  </span>
                </span>
              </div>
              <p>Addis Ababa · 18 Dec · 3:30 PM</p>
              <p className='rounded-2xl bg-white/50 p-3 text-xs dark:bg-white/10'>
                Check the teacher identity on arrival. Bring your book, pen and
                printed worksheet.
              </p>
            </div>
          </div>
        </div>

        <div className='mt-6 rounded-[1.5rem] bg-tint-mint p-5'>
          <div className='flex gap-3'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-success' />
            <p className='text-sm leading-6 text-on-tint-muted'>
              <strong className='text-on-tint'>Child safety:</strong> a parent
              manages the account and receives the class link. An adult should
              be nearby, lessons are not recorded without consent, and teacher
              contact remains known to the parent.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
