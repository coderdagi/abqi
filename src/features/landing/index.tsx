import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Baby,
  Ban,
  BookOpenCheck,
  CalendarCheck,
  GraduationCap,
  MapPin,
  MessageSquareOff,
  Receipt,
  ShieldCheck,
  Star,
  Video,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

const stats = [
  ['4.9', 'Average lesson rating'],
  ['10+', 'Verified teachers'],
  ['12h', 'Receipt check target'],
  ['24h', 'Teacher reply window'],
]

const subjects = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Guitar',
  'Music theory',
  'Homework help',
]

const proofPoints = [
  {
    icon: ShieldCheck,
    title: 'Tested teachers',
    copy: 'Every teacher passes an ID check and a subject exam.',
  },
  {
    icon: MapPin,
    title: 'Online or in person',
    copy: 'Join on Zoom or Meet, or meet a tutor in Addis Ababa.',
  },
  {
    icon: BookOpenCheck,
    title: 'See the progress',
    copy: 'Attendance, notes, homework, and progress after each lesson.',
  },
]

const steps = [
  {
    title: 'Find a teacher',
    copy: 'Filter by subject, area, online or in-person, and price until the right match appears.',
  },
  {
    title: 'Book & pay',
    copy: 'The teacher answers within 24 hours. Pay within 24 hours — the receipt is checked by hand within 12 hours.',
  },
  {
    title: 'Learn safely',
    copy: 'The class link appears after confirmation. Notes and a worksheet follow every lesson.',
  },
]

const safetyRules = [
  {
    icon: Baby,
    title: 'Parent consent for children',
    copy: 'A parent approves the account and every booking for under-18 learners.',
  },
  {
    icon: ShieldCheck,
    title: 'An adult nearby',
    copy: 'For in-person lessons with children, an adult stays in the house or nearby.',
  },
  {
    icon: Video,
    title: 'No recording without consent',
    copy: 'No lesson is recorded unless everyone in the room agrees first.',
  },
  {
    icon: MessageSquareOff,
    title: 'No public chat',
    copy: 'Conversations stay private between learner, teacher, and parent.',
  },
  {
    icon: Ban,
    title: 'No ads, ever',
    copy: 'Abki shows no ads — families browse and book in peace.',
  },
]

const footerColumns = [
  {
    title: 'Product',
    links: [
      { label: 'Find teachers', to: '/teachers' as const },
      { label: 'Sign in', to: '/sign-in' as const },
      { label: 'Teach on Abki', to: '/sign-up' as const },
    ],
  },
  {
    title: 'Help',
    links: [
      { label: 'Help center', to: '/help-center' as const },
      { label: 'Report a problem', to: '/help-center' as const },
    ],
  },
]

export function LandingPage() {
  return (
    <main className='min-h-svh bg-background text-foreground'>
      <nav className='sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur'>
        <div className='mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6 sm:py-4 lg:px-8'>
          <Link
            to='/'
            className='flex items-center gap-2.5 font-semibold tracking-tight'
          >
            <span className='grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm'>
              <GraduationCap className='size-5' aria-hidden />
            </span>
            <span className='text-lg'>Abki</span>
          </Link>
          <div className='order-3 flex w-full flex-wrap items-center gap-x-1 gap-y-1 text-sm font-medium text-muted-foreground sm:order-none sm:w-auto'>
            <a
              className='rounded-full px-3 py-1.5 hover:bg-muted hover:text-foreground'
              href='#how-it-works'
            >
              How it works
            </a>
            <a
              className='rounded-full px-3 py-1.5 hover:bg-muted hover:text-foreground'
              href='#safety'
            >
              Safety
            </a>
            <a
              className='rounded-full px-3 py-1.5 hover:bg-muted hover:text-foreground'
              href='#teach'
            >
              Teach on Abki
            </a>
          </div>
          <div className='flex items-center gap-2'>
            <Button asChild variant='ghost' size='sm'>
              <Link to='/sign-in'>Sign in</Link>
            </Button>
            <Button
              asChild
              size='sm'
              className='rounded-full bg-primary px-4 hover:bg-primary/90'
            >
              <Link to='/teachers'>Find a teacher</Link>
            </Button>
          </div>
        </div>
      </nav>

      <section className='mx-auto grid max-w-6xl gap-10 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8 lg:pt-16 lg:pb-24'>
        <div>
          <p className='mb-5 inline-flex items-center gap-2 rounded-full bg-[#fff1cf] px-4 py-2 text-sm font-semibold text-warning'>
            <Star className='size-4 fill-current' /> Tutoring &amp; training in
            Ethiopia
          </p>
          <h1 className='max-w-3xl text-4xl leading-[1.06] font-semibold tracking-tight sm:text-5xl lg:text-6xl'>
            Learn anything, from anyone you trust.
          </h1>
          <p className='mt-6 max-w-xl text-lg leading-8 text-muted-foreground sm:text-xl'>
            School subjects and practical skills — online or in person across
            Addis Ababa, with teachers who are tested, rated, and reviewed by
            real families.
          </p>
          <div className='mt-8 flex flex-col gap-3 sm:flex-row'>
            <Button
              asChild
              size='lg'
              className='rounded-full bg-primary px-6 hover:bg-primary/90'
            >
              <Link to='/teachers'>
                Find a teacher <ArrowRight className='ms-2 size-4' />
              </Link>
            </Button>
            <Button
              asChild
              size='lg'
              variant='outline'
              className='rounded-full border-primary/25 px-6 text-primary'
            >
              <Link to='/sign-up'>Teach on Abki</Link>
            </Button>
          </div>
          <ul className='mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground'>
            <li className='inline-flex items-center gap-1.5'>
              <ShieldCheck className='size-4 text-teal' /> Verified teachers
            </li>
            <li className='inline-flex items-center gap-1.5'>
              <Receipt className='size-4 text-teal' /> Payments checked by hand
            </li>
            <li className='inline-flex items-center gap-1.5'>
              <CalendarCheck className='size-4 text-teal' /> Parents get every
              class link
            </li>
          </ul>
          <dl className='mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4'>
            {stats.map(([value, label]) => (
              <div
                key={label}
                className='rounded-2xl border border-border bg-muted/40 p-4'
              >
                <dt className='text-2xl font-semibold tracking-tight'>
                  {value}
                </dt>
                <dd className='mt-1 text-xs leading-5 text-muted-foreground'>
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <Card className='overflow-hidden rounded-[2rem] border-0 bg-primary text-primary-foreground shadow-2xl shadow-primary/20'>
          <CardContent className='p-6 sm:p-9'>
            <div className='flex items-center justify-between text-sm text-primary-foreground/70'>
              <span>Abki learning snapshot</span>
              <span className='rounded-full bg-primary-foreground/10 px-3 py-1'>
                Today
              </span>
            </div>
            <div className='mt-10 rounded-3xl bg-background p-5 text-foreground shadow-lg'>
              <div className='flex items-start justify-between gap-4'>
                <div>
                  <p className='text-sm text-muted-foreground'>Next lesson</p>
                  <h2 className='mt-1 text-xl font-semibold'>
                    Mathematics, Grade 8
                  </h2>
                  <p className='mt-1 text-sm text-muted-foreground'>
                    Teacher Dawit · Today 4:00 PM
                  </p>
                </div>
                <span className='rounded-full bg-[#dff4e8] px-3 py-1 text-xs font-semibold text-success'>
                  Confirmed
                </span>
              </div>
              <div className='mt-6 flex items-center justify-between border-t border-border pt-4'>
                <span className='text-sm font-medium'>Payment confirmed</span>
                <Button
                  size='sm'
                  className='rounded-full bg-teal hover:bg-teal/90'
                >
                  Join class
                </Button>
              </div>
            </div>
            <div className='mt-5 grid grid-cols-2 gap-3'>
              <div className='rounded-2xl bg-primary-foreground/10 p-4'>
                <p className='text-sm text-primary-foreground/70'>Attendance</p>
                <p className='mt-2 text-3xl font-semibold'>92%</p>
              </div>
              <div className='rounded-2xl bg-primary-foreground/10 p-4'>
                <p className='text-sm text-primary-foreground/70'>Homework</p>
                <p className='mt-2 text-3xl font-semibold'>6 / 7</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className='border-y border-border bg-background/70'>
        <div className='mx-auto grid max-w-6xl gap-5 px-4 py-9 sm:grid-cols-3 sm:px-6 lg:px-8'>
          {proofPoints.map(({ icon: Icon, title, copy }) => (
            <div key={title} className='flex gap-4 rounded-2xl p-3'>
              <span className='grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-primary'>
                <Icon className='size-5' />
              </span>
              <div>
                <h3 className='font-semibold'>{title}</h3>
                <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                  {copy}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className='mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8'>
        <div className='flex flex-wrap items-center gap-2'>
          {subjects.map((subject) => (
            <span
              key={subject}
              className='rounded-full border border-teal/20 bg-teal/5 px-4 py-1.5 text-sm font-medium text-teal'
            >
              {subject}
            </span>
          ))}
        </div>
        <p className='mt-4 text-sm text-muted-foreground'>
          Academics, skills, hobbies, motivation, psychology, personal
          development.
        </p>
      </section>

      <section
        id='how-it-works'
        className='mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8'
      >
        <div className='max-w-2xl'>
          <p className='text-sm font-semibold tracking-[0.18em] text-teal uppercase'>
            How it works
          </p>
          <h2 className='mt-3 text-3xl font-semibold tracking-tight sm:text-4xl'>
            A clearer path from first search to steady progress.
          </h2>
        </div>
        <div className='mt-10 grid gap-5 sm:grid-cols-3'>
          {steps.map((step, index) => (
            <div
              key={step.title}
              className='rounded-3xl border border-border bg-card p-6'
            >
              <span className='text-sm font-semibold text-primary'>
                0{index + 1}
              </span>
              <h3 className='mt-6 text-xl font-semibold'>{step.title}</h3>
              <div className='mt-4 h-1 w-12 rounded-full bg-highlight' />
              <p className='mt-4 text-sm leading-6 text-muted-foreground'>
                {step.copy}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        id='safety'
        className='mx-auto max-w-6xl px-4 pb-14 sm:px-6 lg:px-8'
      >
        <div className='rounded-[2rem] border border-teal/20 bg-teal/5 p-6 sm:p-10'>
          <div className='max-w-2xl'>
            <p className='text-sm font-semibold tracking-[0.18em] text-teal uppercase'>
              Safety first
            </p>
            <h2 className='mt-3 text-3xl font-semibold tracking-tight sm:text-4xl'>
              Built for learners of every age — and the parents behind them.
            </h2>
          </div>
          <div className='mt-8 grid gap-5 sm:grid-cols-2'>
            {safetyRules.map(({ icon: Icon, title, copy }) => (
              <div
                key={title}
                className='flex gap-4 rounded-2xl bg-background p-5'
              >
                <span className='grid size-11 shrink-0 place-items-center rounded-2xl bg-[#dff4e8] text-success'>
                  <Icon className='size-5' />
                </span>
                <div>
                  <h3 className='font-semibold'>{title}</h3>
                  <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                    {copy}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        id='teach'
        className='mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8'
      >
        <div className='flex flex-col items-start justify-between gap-6 rounded-[2rem] bg-primary px-6 py-10 text-primary-foreground sm:flex-row sm:items-center sm:px-10'>
          <div>
            <h2 className='text-3xl font-semibold tracking-tight'>
              Ready to start?
            </h2>
            <p className='mt-2 max-w-md text-sm leading-6 text-primary-foreground/80'>
              Book your first lesson in minutes — or teach on Abki and reach
              families across Addis Ababa.
            </p>
          </div>
          <div className='flex flex-col gap-3 sm:flex-row'>
            <Button
              asChild
              size='lg'
              className='rounded-full bg-background px-6 text-foreground hover:bg-background/90'
            >
              <Link to='/teachers'>
                Find a teacher <ArrowRight className='ms-2 size-4' />
              </Link>
            </Button>
            <Button
              asChild
              size='lg'
              variant='outline'
              className='rounded-full border-primary-foreground/30 bg-primary-foreground/10 px-6 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground'
            >
              <Link to='/sign-up'>
                <GraduationCap className='ms-2 size-4' /> Sign up
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className='border-t border-border'>
        <div className='mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8'>
          <div className='lg:col-span-2'>
            <div className='flex items-center gap-2.5 font-semibold tracking-tight'>
              <span className='grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm'>
                <GraduationCap className='size-5' aria-hidden />
              </span>
              <span className='text-lg'>Abki</span>
            </div>
            <p className='mt-3 max-w-sm text-sm leading-6 text-muted-foreground'>
              Tutoring &amp; training in Ethiopia — verified teachers, checked
              payments, and real progress after every lesson.
            </p>
          </div>
          {footerColumns.map((column) => (
            <div key={column.title}>
              <h3 className='text-sm font-semibold'>{column.title}</h3>
              <ul className='mt-3 space-y-2 text-sm text-muted-foreground'>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className='hover:text-foreground'>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className='text-sm font-semibold'>Legal</h3>
            <ul className='mt-3 space-y-2 text-sm text-muted-foreground'>
              <li>
                <a href='#' className='hover:text-foreground'>
                  Terms
                </a>
              </li>
              <li>
                <a href='#' className='hover:text-foreground'>
                  Privacy
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className='border-t border-border'>
          <p className='mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8'>
            © 2026 Abki · Addis Ababa, Ethiopia
          </p>
        </div>
      </footer>
    </main>
  )
}
