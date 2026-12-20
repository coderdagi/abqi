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
  Sparkles,
  Star,
  Video,
} from 'lucide-react'
import { LogoMark } from '@/assets/logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/theme-toggle'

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
    tint: 'bg-tint-mint text-success',
  },
  {
    icon: MapPin,
    title: 'Online or in person',
    copy: 'Join on Zoom or Meet, or meet a tutor in Addis Ababa.',
    tint: 'bg-tint-sky text-brand',
  },
  {
    icon: BookOpenCheck,
    title: 'See the progress',
    copy: 'Attendance, notes, homework and progress after each lesson.',
    tint: 'bg-tint-butter text-warning',
  },
]

const steps = [
  {
    title: 'Find a teacher',
    copy: 'Filter by subject, area, online or in-person, and price until the right match appears.',
    tint: 'bg-tint-lilac',
  },
  {
    title: 'Book & pay',
    copy: 'The teacher answers within 24 hours. Pay within 24 hours — the receipt is checked by hand within 12 hours.',
    tint: 'bg-tint-peach',
  },
  {
    title: 'Learn safely',
    copy: 'The class link appears after confirmation. Notes and a worksheet follow every lesson.',
    tint: 'bg-tint-mint',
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
    copy: 'Conversations stay private between learner, teacher and parent.',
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
      <nav className='sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4'>
        <div className='mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-full border border-border/70 bg-card/80 px-3 py-2 shadow-soft backdrop-blur-xl sm:px-4'>
          <Link to='/' className='flex items-center gap-2.5'>
            <LogoMark className='size-9' />
            <span className='font-display text-lg font-semibold tracking-tight'>
              Abki
            </span>
          </Link>
          <div className='order-3 flex w-full flex-wrap items-center gap-1 text-sm font-medium text-muted-foreground sm:order-none sm:w-auto'>
            <a
              className='rounded-full px-3 py-1.5 transition-colors hover:bg-muted hover:text-foreground'
              href='#how-it-works'
            >
              How it works
            </a>
            <a
              className='rounded-full px-3 py-1.5 transition-colors hover:bg-muted hover:text-foreground'
              href='#safety'
            >
              Safety
            </a>
            <a
              className='rounded-full px-3 py-1.5 transition-colors hover:bg-muted hover:text-foreground'
              href='#teach'
            >
              Teach on Abki
            </a>
          </div>
          <div className='flex items-center gap-2'>
            <ThemeToggle className='hidden sm:inline-flex' />
            <Button asChild variant='ghost' size='sm'>
              <Link to='/sign-in'>Sign in</Link>
            </Button>
            <Button asChild size='sm' className='px-4'>
              <Link to='/teachers'>
                Find a teacher <ArrowRight className='size-3.5' />
              </Link>
            </Button>
          </div>
        </div>
      </nav>

      <section className='aurora mx-3 mt-3 overflow-hidden rounded-[2rem] border border-border/60 sm:mx-5'>
        <div className='mx-auto grid max-w-6xl gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase shadow-soft backdrop-blur'>
              <Star className='size-3.5 fill-current text-warning' /> Tutoring
              &amp; training in Ethiopia
            </p>
            <h1 className='mt-6 max-w-3xl font-display text-[2.75rem] leading-[1.02] font-semibold tracking-tight sm:text-6xl'>
              Learn anything, from{' '}
              <span className='text-gradient'>anyone you trust.</span>
            </h1>
            <p className='mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8'>
              School subjects and practical skills — online or in person across
              Addis Ababa, with teachers who are tested, rated and reviewed by
              real families.
            </p>
            <div className='mt-8 flex flex-col gap-3 sm:flex-row'>
              <Button asChild size='lg' variant='brand'>
                <Link to='/teachers'>
                  Find a teacher <ArrowRight className='size-4' />
                </Link>
              </Button>
              <Button asChild size='lg' variant='outline'>
                <Link to='/sign-up'>Teach on Abki</Link>
              </Button>
            </div>
            <ul className='mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground'>
              <li className='inline-flex items-center gap-1.5'>
                <ShieldCheck className='size-4 text-teal' /> Verified teachers
              </li>
              <li className='inline-flex items-center gap-1.5'>
                <Receipt className='size-4 text-teal' /> Payments checked by
                hand
              </li>
              <li className='inline-flex items-center gap-1.5'>
                <CalendarCheck className='size-4 text-teal' /> Parents get every
                class link
              </li>
            </ul>
          </div>

          <div className='relative'>
            <div
              aria-hidden
              className='absolute -inset-6 -z-10 rounded-[3rem] bg-brand/10 blur-3xl'
            />
            <div className='overflow-hidden rounded-[2rem] border border-border/70 bg-card p-3 shadow-float'>
              <img
                src='/images/brand/hero-learner.webp'
                alt='Illustration of a learner studying with books and a laptop'
                className='w-full rounded-[1.5rem] object-cover'
              />
            </div>
            <div className='absolute -start-4 -bottom-5 hidden rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-float backdrop-blur sm:block'>
              <p className='flex items-center gap-2 text-xs font-semibold'>
                <span className='grid size-7 place-items-center rounded-full bg-tint-mint text-success'>
                  <CalendarCheck className='size-4' />
                </span>
                Next lesson confirmed
              </p>
              <p className='mt-1 ps-9 text-xs text-muted-foreground'>
                Mathematics · Today 4:00 PM
              </p>
            </div>
            <div className='absolute -end-3 -top-4 hidden rounded-2xl border border-border/70 bg-card/95 p-3.5 shadow-float backdrop-blur md:block'>
              <p className='text-xs text-muted-foreground'>Attendance</p>
              <p className='mt-0.5 font-display text-xl font-semibold'>92%</p>
            </div>
          </div>
        </div>
      </section>

      <section className='mx-auto max-w-6xl px-4 pt-12 sm:px-6 lg:px-8'>
        <dl className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
          {stats.map(([value, label], index) => (
            <div
              key={label}
              className={`rounded-[1.5rem] p-5 text-on-tint ${
                [
                  'bg-tint-lilac',
                  'bg-tint-peach',
                  'bg-tint-mint',
                  'bg-tint-butter',
                ][index]
              }`}
            >
              <dt className='font-display text-3xl font-semibold tracking-tight'>
                {value}
              </dt>
              <dd className='mt-1 text-xs leading-5 text-on-tint-muted'>
                {label}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className='mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8'>
        <div className='grid gap-4 sm:grid-cols-3'>
          {proofPoints.map(({ icon: Icon, title, copy, tint }) => (
            <div
              key={title}
              className='flex gap-4 rounded-[1.5rem] border border-border/70 bg-card p-5 shadow-soft'
            >
              <span
                className={`grid size-11 shrink-0 place-items-center rounded-2xl ${tint}`}
              >
                <Icon className='size-5' />
              </span>
              <div>
                <h3 className='font-display font-semibold'>{title}</h3>
                <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                  {copy}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className='mx-auto max-w-6xl px-4 pb-4 sm:px-6 lg:px-8'>
        <div className='flex flex-wrap items-center gap-2'>
          {subjects.map((subject, index) => (
            <Badge
              key={subject}
              variant='outline'
              className={`border-transparent px-4 py-1.5 text-sm ${
                [
                  'bg-tint-lilac text-brand',
                  'bg-tint-peach text-on-tint',
                  'bg-tint-mint text-success',
                  'bg-tint-butter text-warning',
                  'bg-tint-sky text-brand',
                  'bg-tint-blush text-on-tint',
                ][index % 6]
              }`}
            >
              {subject}
            </Badge>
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
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase'>
            <Sparkles className='size-3.5 text-brand' /> How it works
          </p>
          <h2 className='mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl'>
            A clearer path from first search to steady progress.
          </h2>
        </div>
        <div className='mt-10 grid gap-4 sm:grid-cols-3'>
          {steps.map((step, index) => (
            <div
              key={step.title}
              className={`relative overflow-hidden rounded-[1.75rem] p-6 ${step.tint}`}
            >
              <span className='font-display text-sm font-semibold text-on-tint-muted'>
                0{index + 1}
              </span>
              <h3 className='mt-6 font-display text-xl font-semibold text-on-tint'>
                {step.title}
              </h3>
              <div className='mt-4 h-1 w-12 rounded-full bg-on-tint/30' />
              <p className='mt-4 text-sm leading-6 text-on-tint-muted'>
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
        <div className='overflow-hidden rounded-[2rem] bg-tint-mint p-6 sm:p-10'>
          <div className='max-w-2xl'>
            <p className='text-[0.68rem] font-semibold tracking-[0.18em] text-success uppercase'>
              Safety first
            </p>
            <h2 className='mt-3 font-display text-3xl font-semibold tracking-tight text-on-tint sm:text-4xl'>
              Built for learners of every age — and the parents behind them.
            </h2>
          </div>
          <div className='mt-8 grid gap-3 sm:grid-cols-2'>
            {safetyRules.map(({ icon: Icon, title, copy }) => (
              <div
                key={title}
                className='flex gap-4 rounded-2xl bg-card/80 p-5 backdrop-blur dark:bg-card/40'
              >
                <span className='grid size-10 shrink-0 place-items-center rounded-full bg-tint-mint text-success'>
                  <Icon className='size-5' />
                </span>
                <div>
                  <h3 className='font-display font-semibold'>{title}</h3>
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
        <div className='relative flex flex-col items-start justify-between gap-8 overflow-hidden rounded-[2rem] bg-primary px-6 py-12 text-primary-foreground shadow-float sm:flex-row sm:items-center sm:px-12'>
          <div
            aria-hidden
            className='pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-brand/30 blur-3xl'
          />
          <div className='relative max-w-lg'>
            <h2 className='font-display text-3xl font-semibold tracking-tight sm:text-4xl'>
              Ready to start?
            </h2>
            <p className='mt-3 text-sm leading-6 opacity-80'>
              Book your first lesson in minutes — or teach on Abki and reach
              families across Addis Ababa.
            </p>
            <div className='mt-7 flex flex-col gap-3 sm:flex-row'>
              <Button
                asChild
                size='lg'
                className='bg-background text-foreground hover:bg-background/90'
              >
                <Link to='/teachers'>
                  Find a teacher <ArrowRight className='size-4' />
                </Link>
              </Button>
              <Button
                asChild
                size='lg'
                variant='outline'
                className='border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground'
              >
                <Link to='/sign-up'>
                  <GraduationCap className='size-4' /> Sign up
                </Link>
              </Button>
            </div>
          </div>
          <img
            src='/images/brand/empty-state.webp'
            alt=''
            aria-hidden
            className='relative hidden w-52 rounded-[1.75rem] sm:block'
          />
        </div>
      </section>

      <footer className='border-t border-border/70'>
        <div className='mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8'>
          <div className='lg:col-span-2'>
            <div className='flex items-center gap-2.5'>
              <LogoMark className='size-9' />
              <span className='font-display text-lg font-semibold tracking-tight'>
                Abki
              </span>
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
                    <Link
                      to={link.to}
                      className='transition-colors hover:text-foreground'
                    >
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
                <a href='#' className='transition-colors hover:text-foreground'>
                  Terms
                </a>
              </li>
              <li>
                <a href='#' className='transition-colors hover:text-foreground'>
                  Privacy
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className='border-t border-border/70'>
          <p className='mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8'>
            © 2026 Abki · Addis Ababa, Ethiopia
          </p>
        </div>
      </footer>
    </main>
  )
}
