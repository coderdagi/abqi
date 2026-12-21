import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  BadgeCheck,
  CalendarCheck,
  Check,
  Clock3,
  Download,
  MapPin,
  Megaphone,
  Receipt,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Video,
} from 'lucide-react'
import { LogoMark } from '@/assets/logo'
import { useI18n } from '@/lib/i18n'
import { openInstallSteps } from '@/lib/pwa'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { Faq, Rail, Reveal, SectionHeading } from './components'
import {
  areaLabel,
  badgeLabel,
  faqs,
  featuredTeachers,
  footerColumns,
  formatLabel,
  proofPoints,
  roles,
  safetyRules,
  stats,
  steps,
  subjectCards,
  subjectLabel,
  testimonials,
} from './data'

const navLinks = [
  { href: '#subjects', key: 'landing.nav_subjects' },
  { href: '#teachers', key: 'landing.nav_teachers' },
  { href: '#needs', key: 'landing.nav_needs' },
  { href: '#how-it-works', key: 'landing.nav_how' },
  { href: '#safety', key: 'landing.nav_safety' },
  { href: '#faq', key: 'landing.nav_faq' },
]

const ticker = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Guitar',
  'Music theory',
  'Homework help',
  'Psychology',
  'Exam prep',
  'Online & in person',
  'Addis Ababa',
]

export function LandingPage() {
  const { t } = useI18n()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // The sticky bar would cover the footer links, so it steps aside there.
  const footerRef = useRef<HTMLElement | null>(null)
  const [atFooter, setAtFooter] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const node = footerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setAtFooter(entry.isIntersecting)
      },
      { rootMargin: '0px 0px -35% 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <main className='min-h-svh bg-background text-foreground'>
      {/* ── Navigation ───────────────────────────────────────────── */}
      <nav className='sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4'>
        <div
          className={cn(
            'mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-full border px-3 py-2 backdrop-blur-xl transition-shadow sm:px-4',
            scrolled
              ? 'border-border/70 bg-card/90 shadow-float'
              : 'border-border/60 bg-card/75 shadow-soft'
          )}
        >
          <Link to='/' className='flex items-center gap-2.5'>
            <LogoMark className='size-9' />
            <span className='font-display text-lg font-semibold tracking-tight'>
              Abki
            </span>
          </Link>
          <div className='-mx-1 no-scrollbar hidden items-center gap-0.5 text-sm font-medium text-muted-foreground sm:flex'>
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className='rounded-full px-3 py-1.5 whitespace-nowrap transition-colors hover:bg-muted hover:text-foreground'
              >
                {t(link.key)}
              </a>
            ))}
          </div>
          <div className='ms-auto flex items-center gap-1'>
            <button
              type='button'
              onClick={() => setMenuOpen(true)}
              aria-label={t('nav.menu')}
              className='grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted sm:hidden sm:size-10'
            >
              <Menu className='size-5' />
            </button>
            <LanguageSwitcher compact className='sm:hidden' />
            <LanguageSwitcher className='hidden sm:inline-flex' />
            <ThemeToggle />
            <Button
              asChild
              variant='ghost'
              size='sm'
              className='hidden sm:inline-flex'
            >
              <Link to='/sign-in'>{t('landing.signin')}</Link>
            </Button>
            <Button asChild size='sm' className='hidden px-4 sm:inline-flex'>
              <Link to='/teachers'>
                {t('landing.find_teacher')} <ArrowRight className='size-3.5' />
              </Link>
            </Button>
          </div>
        </div>
      </nav>

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className='aurora relative mx-3 mt-3 overflow-hidden rounded-[2rem] border border-border/60 sm:mx-5 sm:rounded-[2.25rem]'>
        <div
          aria-hidden
          className='pointer-events-none absolute inset-0 dot-grid [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)] opacity-40'
        />
        <div
          aria-hidden
          className='pointer-events-none absolute -start-24 top-24 size-72 rounded-full bg-brand/15 blur-3xl'
        />
        <div
          aria-hidden
          className='pointer-events-none absolute end-10 bottom-0 size-64 rounded-full bg-highlight/25 blur-3xl'
        />

        <div className='relative mx-auto grid max-w-6xl gap-7 px-4 pt-8 pb-10 sm:gap-12 sm:px-8 sm:py-16 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:py-20'>
          <div>
            <div className='inline-flex items-center gap-3 rounded-full border border-border/70 bg-card/80 py-1 ps-1 pe-3.5 shadow-soft backdrop-blur'>
              <span className='flex -space-x-2 ps-1'>
                {featuredTeachers.map((teacher) => (
                  <img
                    key={teacher.name}
                    src={teacher.photo}
                    alt=''
                    aria-hidden
                    className='size-7 rounded-full border-2 border-card object-cover'
                  />
                ))}
              </span>
              <span className='flex items-center gap-1 text-xs font-semibold'>
                <Star className='size-3.5 fill-warning text-warning' />
                4.9
                <span className='font-normal text-muted-foreground'>
                  · {t('landing.rating_families')}
                </span>
              </span>
            </div>

            <h1 className='mt-5 max-w-3xl font-display text-[2rem] leading-[1.04] font-semibold tracking-tight text-balance sm:mt-6 sm:text-6xl'>
              {t('landing.hero_1')}{' '}
              <span className='relative inline-block'>
                <span className='text-gradient'>{t('landing.hero_2')}</span>
                <svg
                  aria-hidden
                  viewBox='0 0 300 12'
                  className='absolute start-0 -bottom-2 h-2.5 w-full text-highlight'
                  preserveAspectRatio='none'
                >
                  <path
                    d='M2 8c60-6 130-7 296-3'
                    fill='none'
                    stroke='currentColor'
                    strokeWidth='6'
                    strokeLinecap='round'
                  />
                </svg>
              </span>
            </h1>

            <p className='mt-4 max-w-xl text-[0.92rem] leading-6 text-muted-foreground sm:mt-6 sm:text-lg sm:leading-8'>
              {t('landing.hero_sub')}
            </p>

            <div className='mt-6 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:gap-3'>
              <Button asChild size='lg' variant='brand'>
                <Link to='/teachers'>
                  {t('landing.find_teacher')} <ArrowRight className='size-4' />
                </Link>
              </Button>
              <Button asChild size='lg' variant='outline'>
                <Link to='/sign-up'>{t('landing.teach')}</Link>
              </Button>
            </div>

            <p className='mt-4 rounded-2xl border border-border/60 bg-card/60 px-3.5 py-2.5 text-[0.8rem] leading-5 text-muted-foreground sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:text-sm'>
              {t('landing.not_sure')}{' '}
              <Link
                to='/needs'
                className='font-semibold text-brand underline-offset-4 hover:underline'
              >
                {t('landing.post_request')}
              </Link>{' '}
              {t('landing.post_request_suffix')}
            </p>

            <ul className='mt-5 flex flex-wrap gap-1.5 text-[0.72rem] text-muted-foreground sm:mt-7 sm:flex-nowrap sm:gap-x-5 sm:gap-y-2 sm:text-sm'>
              <li className='inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/60 px-2.5 py-1.5 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0'>
                <ShieldCheck className='size-4 text-teal' />{' '}
                {t('landing.trust_id')}
              </li>
              <li className='inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/60 px-2.5 py-1.5 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0'>
                <Receipt className='size-4 text-teal' />{' '}
                {t('landing.trust_receipt')}
              </li>
              <li className='inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/60 px-2.5 py-1.5 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0'>
                <CalendarCheck className='size-4 text-teal' />{' '}
                {t('landing.trust_parents')}
              </li>
            </ul>
          </div>

          <div className='relative'>
            <div
              aria-hidden
              className='absolute -inset-6 -z-10 rounded-[3rem] bg-brand/10 blur-3xl'
            />
            <div className='overflow-hidden rounded-[1.75rem] border border-border/70 bg-card p-2 shadow-float sm:rounded-[2rem] sm:p-2.5'>
              <img
                src='/images/brand/hero-learner.webp'
                alt='Illustration of a learner studying with books and a laptop'
                className='w-full rounded-[1.35rem] object-cover sm:rounded-[1.6rem]'
              />
            </div>

            {/* Phones: the floating cards would cover the art, so the same
                signal sits in a compact strip underneath it instead. */}
            <div className='mt-2.5 flex items-stretch gap-2 sm:hidden'>
              <div className='flex flex-1 items-center gap-2 rounded-2xl border border-border/70 bg-card/95 px-3 py-2 shadow-soft'>
                <span className='grid size-7 shrink-0 place-items-center rounded-full bg-tint-mint text-success'>
                  <CalendarCheck className='size-4' />
                </span>
                <span className='min-w-0 text-[0.68rem] leading-4'>
                  <span className='block font-semibold'>
                    {t('landing.next_lesson')}
                  </span>
                  <span className='block truncate text-muted-foreground'>
                    {t('landing.subjects_math')} · 4:00 PM
                  </span>
                </span>
              </div>
              <div className='shrink-0 rounded-2xl border border-border/70 bg-card/95 px-3 py-2 text-center shadow-soft'>
                <span className='block text-[0.58rem] text-muted-foreground'>
                  {t('landing.attendance')}
                </span>
                <span className='font-display text-sm font-semibold'>92%</span>
              </div>
            </div>

            <div className='absolute -start-3 -bottom-6 hidden w-56 rounded-2xl border border-border/70 bg-card/95 p-3 shadow-float backdrop-blur sm:block'>
              <p className='flex items-center gap-2 text-xs font-semibold'>
                <span className='grid size-7 place-items-center rounded-full bg-tint-mint text-success'>
                  <CalendarCheck className='size-4' />
                </span>
                {t('landing.next_lesson')}
              </p>
              <p className='mt-1 ps-9 text-xs text-muted-foreground'>
                {t('landing.subjects_math')} · {t('messages.today')} 4:00 PM
              </p>
            </div>

            <div className='absolute -end-2 -top-5 hidden rounded-2xl border border-border/70 bg-card/95 px-3.5 py-3 shadow-float backdrop-blur md:block'>
              <p className='text-[0.7rem] text-muted-foreground'>
                {t('landing.attendance')}
              </p>
              <p className='mt-0.5 font-display text-xl font-semibold'>92%</p>
              <div className='mt-1.5 h-1 w-20 rounded-full bg-muted'>
                <div className='h-full w-[92%] rounded-full bg-success' />
              </div>
            </div>

            <div className='absolute -end-1 bottom-14 hidden items-center gap-2 rounded-full border border-border/70 bg-card/95 py-1 ps-1 pe-3 shadow-float backdrop-blur lg:flex'>
              <img
                src={featuredTeachers[0].photo}
                alt=''
                aria-hidden
                className='size-7 rounded-full object-cover'
              />
              <span className='text-[0.7rem] font-semibold'>
                {t('support.verified_teacher')}
              </span>
              <BadgeCheck className='size-4 text-brand' />
            </div>
          </div>
        </div>
      </section>

      {/* ── Subject ticker ───────────────────────────────────────── */}
      <div className='mt-6 overflow-hidden border-y border-border/60 bg-card/40 marquee-mask py-2.5 sm:py-3'>
        <div className='flex w-max animate-marquee items-center gap-3'>
          {[...ticker, ...ticker].map((item, index) => {
            const label = subjectLabel(item, t)
            return (
              <span
                key={`${item}-${index}`}
                className='inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card px-3 py-1.5 text-[0.7rem] font-medium whitespace-nowrap text-muted-foreground shadow-soft sm:gap-2 sm:px-3.5 sm:text-xs'
              >
                <Sparkles className='size-3 text-brand' />
                {label}
              </span>
            )
          })}
        </div>
      </div>

      {/* ── Stats ────────────────────────────────────────────────── */}
      <section className='mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-8'>
        <dl className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
          {stats.map(([value, labelKey], index) => (
            <Reveal key={labelKey} delay={index * 70}>
              <div
                className={cn(
                  'h-full rounded-[1.25rem] p-4 text-on-tint sm:rounded-[1.5rem] sm:p-5',
                  [
                    'bg-tint-lilac',
                    'bg-tint-peach',
                    'bg-tint-mint',
                    'bg-tint-butter',
                  ][index]
                )}
              >
                <dt className='font-display text-[1.7rem] font-semibold tracking-tight sm:text-3xl'>
                  {value}
                </dt>
                <dd className='mt-1 text-[0.7rem] leading-4 text-on-tint-muted sm:text-xs sm:leading-5'>
                  {t(labelKey)}
                </dd>
              </div>
            </Reveal>
          ))}
        </dl>
      </section>

      {/* ── Proof points ─────────────────────────────────────────── */}
      <section className='mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8'>
        <Rail className='sm:grid-cols-3'>
          {proofPoints.map(({ icon: Icon, titleKey, copyKey, tint }, index) => (
            <Reveal
              key={titleKey}
              delay={index * 80}
              className='w-[84%] shrink-0 snap-start sm:w-auto'
            >
              <div className='flex h-full gap-3.5 rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft transition-shadow hover:shadow-card sm:gap-4 sm:rounded-[1.5rem] sm:p-5'>
                <span
                  className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-2xl sm:size-11',
                    tint
                  )}
                >
                  <Icon className='size-[1.1rem] sm:size-5' />
                </span>
                <div>
                  <h3 className='font-display text-[0.95rem] font-semibold sm:text-base'>
                    {t(titleKey)}
                  </h3>
                  <p className='mt-1 text-[0.8rem] leading-5 text-muted-foreground sm:text-sm sm:leading-6'>
                    {t(copyKey)}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </Rail>
      </section>

      {/* ── Subjects ─────────────────────────────────────────────── */}
      <section
        id='subjects'
        className='mx-auto max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6 lg:px-8'
      >
        <SectionHeading
          eyebrow={t('landing.sec_subjects_eyebrow')}
          title={t('landing.sec_subjects_title')}
          description={t('landing.sec_subjects_desc')}
          actions={
            <Button asChild variant='outline'>
              <Link to='/teachers'>
                {t('landing.sec_subjects_cta')}{' '}
                <ArrowRight className='size-4' />
              </Link>
            </Button>
          }
        />

        <Rail className='mt-6 sm:mt-8 sm:grid-cols-3 lg:grid-cols-4'>
          {subjectCards.map((card, index) => (
            <Reveal
              key={card.name}
              delay={index * 45}
              className='w-[44%] shrink-0 snap-start sm:w-auto'
            >
              <Link
                to='/teachers'
                search={{
                  subject: card.name.replace(
                    'Science & homework',
                    'Homework help'
                  ),
                }}
                className='group relative block h-full overflow-hidden rounded-[1.35rem] border border-border/70 bg-card p-2 shadow-soft lift hover:shadow-float active:scale-[0.99] sm:rounded-[1.5rem] sm:p-2.5'
              >
                <div
                  className={cn('overflow-hidden rounded-[1rem]', card.tint)}
                >
                  <img
                    src={card.image}
                    alt=''
                    aria-hidden
                    loading='lazy'
                    className='aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]'
                  />
                </div>
                <div className='flex items-end justify-between gap-2 px-1.5 pt-2.5 pb-1 sm:pt-3'>
                  <div>
                    <p className='font-display text-[0.8rem] leading-tight font-semibold tracking-tight sm:text-sm'>
                      {subjectLabel(card.name, t)}
                    </p>
                    <p className='mt-0.5 text-[0.68rem] text-muted-foreground sm:text-xs'>
                      {card.teachers}{' '}
                      {card.teachers === 1
                        ? t('landing.teacher_one')
                        : t('landing.teacher_many')}
                    </p>
                  </div>
                  <span className='grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground'>
                    <ArrowUpRight className='size-3.5' />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </Rail>
      </section>

      {/* ── Featured teachers ────────────────────────────────────── */}
      <section
        id='teachers'
        className='scroll-mt-28 bg-muted/30 py-10 sm:py-14'
      >
        <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
          <SectionHeading
            eyebrow={t('landing.sec_teachers_eyebrow')}
            title={t('landing.sec_teachers_title')}
            description={t('landing.sec_teachers_desc')}
            actions={
              <Button asChild>
                <Link to='/teachers'>
                  {t('landing.sec_teachers_cta')}{' '}
                  <ArrowRight className='size-4' />
                </Link>
              </Button>
            }
          />

          <Rail className='mt-6 sm:mt-8 sm:grid-cols-2 lg:grid-cols-3'>
            {featuredTeachers.map((teacher, index) => (
              <Reveal
                key={teacher.name}
                delay={index * 80}
                className='w-[84%] shrink-0 snap-start sm:w-auto'
              >
                <article className='group flex h-full flex-col overflow-hidden rounded-[1.5rem] border border-border/70 bg-card shadow-soft lift hover:shadow-float active:scale-[0.995] sm:rounded-[1.75rem]'>
                  <div className='relative'>
                    <img
                      src={teacher.photo}
                      alt={`Portrait of ${teacher.name}`}
                      loading='lazy'
                      className='aspect-[5/4] w-full object-cover sm:aspect-[4/3]'
                    />
                    <span className='absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 text-[0.7rem] font-semibold shadow-soft backdrop-blur'>
                      <BadgeCheck className='size-3.5 text-brand' />{' '}
                      {t('landing.trust_id_badge')}
                    </span>
                    <span className='absolute end-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[0.7rem] font-semibold text-primary-foreground'>
                      {badgeLabel(teacher.badge, t)}
                    </span>
                  </div>
                  <div className='flex flex-1 flex-col p-4 sm:p-5'>
                    <div className='flex items-start justify-between gap-2'>
                      <div>
                        <h3 className='font-display text-lg leading-tight font-semibold tracking-tight'>
                          {teacher.name}
                        </h3>
                        <p className='mt-0.5 text-sm text-muted-foreground'>
                          {subjectLabel(teacher.subject, t)}
                        </p>
                      </div>
                      <span className='inline-flex shrink-0 items-center gap-1 rounded-full bg-tint-butter px-2.5 py-1 text-xs font-semibold text-warning'>
                        <Star className='size-3.5 fill-warning' />
                        {teacher.rating}
                      </span>
                    </div>

                    <div className='mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground'>
                      <span className='inline-flex items-center gap-1.5'>
                        <MapPin className='size-3.5' />{' '}
                        {areaLabel(teacher.area, t)}
                      </span>
                      <span className='inline-flex items-center gap-1.5'>
                        <Video className='size-3.5' />{' '}
                        {formatLabel(teacher.format, t)}
                      </span>
                    </div>

                    <div className='mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-4'>
                      <p className='text-sm'>
                        <span className='font-display text-lg font-semibold'>
                          {t('landing.per_lesson_price', {
                            price: teacher.priceEtb,
                          })}
                        </span>
                      </p>
                      <span className='text-xs text-muted-foreground'>
                        {t('landing.reviews_count', { count: teacher.reviews })}
                      </span>
                    </div>

                    <Button asChild variant='soft' className='mt-4 w-full'>
                      <Link to='/teachers' search={{ teacher: teacher.id }}>
                        {t('landing.view_profile')}
                      </Link>
                    </Button>
                  </div>
                </article>
              </Reveal>
            ))}
          </Rail>
        </div>
      </section>

      {/* ── How it works ─────────────────────────────────────────── */}
      <section
        id='how-it-works'
        className='mx-auto max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6 sm:py-14 lg:px-8'
      >
        <SectionHeading
          eyebrow={t('landing.sec_how_eyebrow')}
          title={t('landing.sec_how_title')}
          description={t('landing.sec_how_desc')}
        />

        <div className='relative mt-6 grid gap-3 sm:mt-10 sm:grid-cols-3 sm:gap-4'>
          <div
            aria-hidden
            className='absolute inset-x-10 top-16 hidden h-[3px] rounded-full dotted-rail opacity-40 sm:block'
            style={{ backgroundSize: '10px 6px', backgroundRepeat: 'repeat-x' }}
          />
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <Reveal key={step.titleKey} delay={index * 90}>
                <div
                  className={cn(
                    'relative h-full overflow-hidden rounded-[1.5rem] p-5 sm:rounded-[1.75rem] sm:p-6',
                    step.tint
                  )}
                >
                  <div className='flex items-center justify-between'>
                    <span className='grid size-10 place-items-center rounded-2xl bg-card/70 text-on-tint shadow-soft backdrop-blur sm:size-11'>
                      <Icon className='size-5' />
                    </span>
                    <span className='font-display text-sm font-semibold text-on-tint-muted'>
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className='mt-4 font-display text-lg leading-tight font-semibold text-on-tint sm:mt-6 sm:text-xl'>
                    {t(step.titleKey)}
                  </h3>
                  <div className='mt-3 h-1 w-10 rounded-full bg-on-tint/30 sm:mt-4 sm:w-12' />
                  <p className='mt-3 text-[0.82rem] leading-6 text-on-tint-muted sm:mt-4 sm:text-sm'>
                    {t(step.copyKey)}
                  </p>
                </div>
              </Reveal>
            )
          })}
        </div>
      </section>

      {/* ── Student needs: ask and let teachers approach ─────────── */}
      <section
        id='needs'
        className='mx-auto max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6 sm:py-14 lg:px-8'
      >
        <Reveal>
          <div className='relative overflow-hidden rounded-[2rem] border border-border/60 bg-primary text-primary-foreground shadow-float'>
            <img
              src='/images/brand/wash-teaching.webp'
              alt=''
              aria-hidden
              loading='lazy'
              className='pointer-events-none absolute inset-0 size-full object-cover opacity-25 mix-blend-luminosity'
            />
            <div className='relative grid gap-6 p-5 sm:gap-8 sm:p-9 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-10'>
              <div>
                <p className='inline-flex items-center gap-2 rounded-full bg-highlight/90 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-[#14131a] uppercase'>
                  <Megaphone className='size-3.5' />{' '}
                  {t('landing.sec_needs_eyebrow')}
                </p>
                <h2 className='mt-3 font-display text-[1.55rem] leading-[1.1] font-semibold tracking-tight text-balance sm:mt-4 sm:text-[2.4rem]'>
                  {t('landing.sec_needs_title')}
                </h2>
                <p className='mt-2.5 max-w-lg text-[0.82rem] leading-6 text-primary-foreground/75 sm:mt-3 sm:text-base sm:leading-7'>
                  {t('landing.sec_needs_desc')}
                </p>

                <ul className='mt-5 space-y-2.5 text-[0.82rem] sm:mt-6 sm:space-y-3 sm:text-sm'>
                  {[
                    {
                      icon: Megaphone,
                      titleKey: 'landing.need.1_title',
                      copyKey: 'landing.need.1_copy',
                    },
                    {
                      icon: Users,
                      titleKey: 'landing.need.2_title',
                      copyKey: 'landing.need.2_copy',
                    },
                    {
                      icon: Star,
                      titleKey: 'landing.need.3_title',
                      copyKey: 'landing.need.3_copy',
                    },
                  ].map((item) => (
                    <li key={item.titleKey} className='flex items-start gap-3'>
                      <span className='mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-primary-foreground/10'>
                        <item.icon className='size-4' />
                      </span>
                      <span>
                        <span className='font-semibold'>
                          {t(item.titleKey)}
                        </span>
                        <span className='block text-primary-foreground/70'>
                          {t(item.copyKey)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>

                <div className='mt-6 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:gap-3'>
                  <Button asChild size='lg' variant='highlight'>
                    <Link to='/needs'>
                      {t('landing.sec_needs_cta')}{' '}
                      <ArrowRight className='size-4' />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size='lg'
                    className='border border-primary-foreground/25 bg-transparent text-primary-foreground hover:bg-primary-foreground/10'
                  >
                    <Link to='/teachers'>{t('landing.sec_needs_cta2')}</Link>
                  </Button>
                </div>
                <p className='mt-3 text-xs text-primary-foreground/60'>
                  {t('landing.sec_needs_note')}
                </p>
              </div>

              <div className='relative min-w-0'>
                <div className='-mx-1 no-scrollbar flex w-full min-w-0 snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pb-1 sm:mx-0 sm:block sm:space-y-3 sm:overflow-visible sm:px-0 sm:pb-0'>
                  {[
                    {
                      subject: 'landing.subjects_vocal',
                      tint: 'bg-tint-lilac text-brand',
                      title: 'landing.preview.title1',
                      meta: 'landing.preview.meta1',
                      foot: t('landing.preview.approaches', {
                        count: 2,
                        time: t('landing.preview.hours_ago', { count: 2 }),
                      }),
                    },
                    {
                      subject: 'landing.subjects_math',
                      tint: 'bg-tint-butter text-warning',
                      title: 'landing.preview.title2',
                      meta: 'landing.preview.meta2',
                      foot: t('landing.preview.approach_one', {
                        count: 1,
                        time: t('landing.preview.hours_ago', { count: 5 }),
                      }),
                    },
                    {
                      subject: 'landing.subjects_guitar',
                      tint: 'bg-tint-mint text-success',
                      title: 'landing.preview.title3',
                      meta: 'landing.preview.meta3',
                      foot: t('landing.preview.just_posted'),
                    },
                  ].map((item, index) => (
                    <div
                      key={item.title}
                      className={cn(
                        'w-[78%] shrink-0 snap-start rounded-[1.25rem] border border-border/60 bg-card p-3.5 text-foreground shadow-float transition-transform duration-300 sm:w-auto sm:rounded-[1.35rem] sm:p-4',
                        index === 0 && 'sm:-rotate-1',
                        index === 1 && 'sm:translate-x-4 sm:rotate-[0.6deg]',
                        index === 2 && 'sm:-translate-x-2 sm:-rotate-[0.8deg]'
                      )}
                    >
                      <div className='flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2'>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
                            item.tint
                          )}
                        >
                          {t(item.subject)}
                        </span>
                        <span className='text-[0.68rem] text-muted-foreground'>
                          {item.foot}
                        </span>
                      </div>
                      <p className='mt-2 text-sm leading-5 font-semibold'>
                        {t(item.title)}
                      </p>
                      <p className='mt-1 text-xs text-muted-foreground'>
                        {t(item.meta)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className='mt-2.5 inline-flex rounded-full bg-highlight px-3 py-1.5 text-[0.66rem] font-semibold text-[#14131a] shadow-pill sm:absolute sm:-end-2 sm:-top-3 sm:mt-0 sm:text-[0.68rem]'>
                  {t('landing.preview.teachers_approached', { count: 3 })}
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Product preview ──────────────────────────────────────── */}
      <section className='mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8'>
        <div className='grid items-center gap-7 sm:gap-10 lg:grid-cols-[0.95fr_1.05fr]'>
          <div>
            <SectionHeading
              eyebrow={t('landing.sec_workspace_eyebrow')}
              title={t('landing.sec_workspace_title')}
              description={t('landing.sec_workspace_desc')}
            />
            <ul className='mt-4 space-y-2.5 text-[0.82rem] sm:mt-6 sm:space-y-3 sm:text-sm'>
              {[
                'landing.workspace.1',
                'landing.workspace.2',
                'landing.workspace.3',
                'landing.workspace.4',
              ].map((key) => (
                <li key={key} className='flex items-start gap-2.5'>
                  <span className='mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-tint-mint text-success'>
                    <Check className='size-3' />
                  </span>
                  <span className='leading-6 text-muted-foreground'>
                    {t(key)}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              asChild
              variant='soft'
              className='mt-5 w-full sm:mt-7 sm:w-auto'
            >
              <Link to='/sign-in'>
                {t('landing.workspace_cta')} <ArrowRight className='size-4' />
              </Link>
            </Button>
          </div>

          <Reveal>
            <div className='relative'>
              <div
                aria-hidden
                className='absolute -inset-4 -z-10 rounded-[3rem] bg-tint-lilac/60 blur-2xl dark:bg-brand/10'
              />
              <div className='overflow-hidden rounded-[1.4rem] border border-border/70 bg-card shadow-float sm:rounded-[1.75rem]'>
                <div className='flex items-center gap-1.5 border-b border-border/60 bg-muted/40 px-3 py-2 sm:gap-2 sm:px-4 sm:py-2.5'>
                  <span className='size-2.5 rounded-full bg-destructive/60' />
                  <span className='size-2.5 rounded-full bg-warning/60' />
                  <span className='size-2.5 rounded-full bg-success/60' />
                  <span className='mx-auto rounded-full border border-border/60 bg-card px-2.5 py-0.5 text-[0.6rem] text-muted-foreground sm:px-3 sm:text-[0.65rem]'>
                    abki.app/dashboard
                  </span>
                </div>

                <div className='space-y-2.5 p-2.5 sm:space-y-3 sm:p-4'>
                  <div className='flex items-center gap-2.5 rounded-[1.05rem] border border-border/60 bg-tint-mint/60 p-2.5 sm:gap-3 sm:rounded-[1.15rem] sm:p-3'>
                    <img
                      src={featuredTeachers[0].photo}
                      alt=''
                      aria-hidden
                      className='size-10 rounded-full object-cover'
                    />
                    <div className='min-w-0 flex-1'>
                      <p className='truncate text-sm font-semibold'>
                        {t('landing.subjects_math')} · Dawit B.
                      </p>
                      <p className='flex items-center gap-1 text-[0.68rem] text-muted-foreground sm:text-xs'>
                        <Clock3 className='size-3' />{' '}
                        {t('landing.preview.today')} 4:00 PM ·{' '}
                        {t('landing.format_online')}
                      </p>
                    </div>
                    <span className='rounded-full bg-primary px-2.5 py-1.5 text-[0.65rem] font-semibold text-primary-foreground sm:px-3 sm:text-[0.7rem]'>
                      {t('landing.preview.join')}
                    </span>
                  </div>

                  <div className='grid gap-2.5 sm:grid-cols-2 sm:gap-3'>
                    <div className='rounded-[1.05rem] border border-border/60 bg-card/70 p-2.5 sm:rounded-[1.15rem] sm:p-3'>
                      <p className='text-[0.7rem] text-muted-foreground'>
                        {t('landing.preview.progress', {
                          subject: t('landing.subjects_math'),
                        })}
                      </p>
                      <div className='mt-2 flex items-center gap-3'>
                        <div
                          className='grid size-12 place-items-center rounded-full sm:size-14'
                          style={{
                            background:
                              'conic-gradient(var(--brand) 72%, color-mix(in srgb, var(--muted-foreground) 18%, transparent) 72%)',
                          }}
                        >
                          <span className='grid size-9 place-items-center rounded-full bg-card text-[0.68rem] font-semibold sm:size-10 sm:text-xs'>
                            72%
                          </span>
                        </div>
                        <div className='text-xs leading-5 text-muted-foreground'>
                          <p className='font-semibold text-foreground'>
                            {t('landing.preview.lessons', {
                              done: 9,
                              total: 12,
                            })}
                          </p>
                          <p>{t('landing.preview.worksheets', { count: 3 })}</p>
                        </div>
                      </div>
                    </div>

                    <div className='rounded-[1.05rem] border border-border/60 bg-card/70 p-2.5 sm:rounded-[1.15rem] sm:p-3'>
                      <p className='text-[0.7rem] text-muted-foreground'>
                        {t('landing.preview.payment')}
                      </p>
                      <p className='mt-1 font-display text-lg font-semibold'>
                        ETB 450
                      </p>
                      <span className='mt-1 inline-flex items-center gap-1 rounded-full bg-tint-butter px-2 py-0.5 text-[0.65rem] font-semibold text-warning'>
                        <Receipt className='size-3' />{' '}
                        {t('landing.preview.receipt_checked')}
                      </span>
                      <p className='mt-2 text-[0.65rem] leading-4 text-muted-foreground'>
                        {t('landing.preview.verified', {
                          time: t('landing.preview.hours_ago', { count: 11 }),
                          ref: '8842',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className='flex items-center justify-between gap-2 rounded-[1.05rem] border border-border/60 bg-card/70 px-2.5 py-2 sm:rounded-[1.15rem] sm:px-3 sm:py-2.5'>
                    <p className='text-xs font-medium'>
                      {t('landing.preview.next_invoice')}
                    </p>
                    <p className='text-xs text-muted-foreground'>
                      {t('landing.preview.reminder', {
                        day: t('landing.preview.friday'),
                        time: '4:00 PM',
                      })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Roles ────────────────────────────────────────────────── */}
      <section className='mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8'>
        <SectionHeading
          eyebrow={t('landing.sec_roles_eyebrow')}
          title={t('landing.sec_roles_title')}
          description={t('landing.sec_roles_desc')}
        />
        <div className='mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-3 lg:grid-cols-4'>
          {roles.map((role, index) => {
            const Icon = role.icon
            return (
              <Reveal key={role.titleKey} delay={index * 70}>
                <div className='group h-full rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft transition-shadow hover:shadow-card sm:rounded-[1.5rem] sm:p-5'>
                  <span
                    className={cn(
                      'grid size-10 place-items-center rounded-2xl sm:size-11',
                      role.tint
                    )}
                  >
                    <Icon className='size-[1.1rem] sm:size-5' />
                  </span>
                  <h3 className='mt-3 font-display text-[0.95rem] leading-tight font-semibold tracking-tight sm:mt-4 sm:text-lg'>
                    {t(role.titleKey)}
                  </h3>
                  <p className='mt-1 text-[0.72rem] leading-5 text-muted-foreground sm:mt-1.5 sm:text-sm sm:leading-6'>
                    {t(role.copyKey)}
                  </p>
                </div>
              </Reveal>
            )
          })}
        </div>
      </section>

      {/* ── Testimonials ─────────────────────────────────────────── */}
      <section className='bg-muted/30 py-10 sm:py-14'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
          <SectionHeading
            eyebrow={t('landing.sec_voices_eyebrow')}
            title={t('landing.sec_voices_title')}
          />
          <Rail className='mt-6 sm:mt-8 sm:grid-cols-2 lg:grid-cols-3'>
            {testimonials.map((item, index) => (
              <Reveal
                key={item.name}
                delay={index * 80}
                className='w-[85%] shrink-0 snap-start sm:w-auto'
              >
                <figure className='flex h-full flex-col justify-between rounded-[1.4rem] border border-border/70 bg-card p-5 shadow-soft sm:rounded-[1.75rem] sm:p-6'>
                  <div>
                    <div className='flex gap-0.5'>
                      {Array.from({ length: 5 }).map((_, star) => (
                        <Star
                          key={star}
                          className='size-4 fill-warning text-warning'
                        />
                      ))}
                    </div>
                    <blockquote className='mt-3 text-[0.82rem] leading-6 text-foreground/90 sm:mt-4 sm:text-sm sm:leading-7'>
                      “{t(item.quoteKey)}”
                    </blockquote>
                  </div>
                  <figcaption className='mt-5 flex items-center gap-2.5 border-t border-border/60 pt-3.5 sm:mt-6 sm:gap-3 sm:pt-4'>
                    <span
                      className={cn(
                        'grid size-9 place-items-center rounded-full text-xs font-semibold',
                        item.tint
                      )}
                    >
                      {item.initials}
                    </span>
                    <div>
                      <p className='text-sm font-semibold'>{item.name}</p>
                      <p className='text-xs text-muted-foreground'>
                        {t(item.roleKey)}
                      </p>
                    </div>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </Rail>
        </div>
      </section>

      {/* ── Safety ───────────────────────────────────────────────── */}
      <section
        id='safety'
        className='mx-auto max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6 sm:py-14 lg:px-8'
      >
        <div className='overflow-hidden rounded-[1.6rem] bg-tint-mint sm:rounded-[2rem]'>
          <div className='grid items-center gap-6 p-4 sm:gap-8 sm:p-10 lg:grid-cols-[0.9fr_1.1fr]'>
            <div>
              <p className='text-[0.68rem] font-semibold tracking-[0.18em] text-success uppercase'>
                {t('landing.sec_safety_eyebrow')}
              </p>
              <h2 className='mt-2.5 font-display text-[1.6rem] leading-[1.1] font-semibold tracking-tight text-balance text-on-tint sm:mt-3 sm:text-[2.4rem]'>
                {t('landing.sec_safety_title')}
              </h2>
              <p className='mt-2.5 max-w-lg text-[0.82rem] leading-6 text-on-tint-muted sm:mt-3 sm:text-sm'>
                {t('landing.sec_safety_desc')}
              </p>
              <div className='mt-5 overflow-hidden rounded-[1.2rem] border border-on-tint/10 shadow-soft sm:mt-6 sm:rounded-[1.4rem]'>
                <img
                  src='/images/brand/safety-home.webp'
                  alt='A parent and child sitting together during an online lesson at home'
                  loading='lazy'
                  className='aspect-[16/10] w-full object-cover sm:aspect-[4/3]'
                />
              </div>
            </div>

            <div className='grid gap-2.5 sm:gap-3'>
              {safetyRules.map(({ icon: Icon, titleKey, copyKey }, index) => (
                <Reveal key={titleKey} delay={index * 60}>
                  <div className='flex gap-3 rounded-[1.15rem] bg-card/80 p-3.5 backdrop-blur transition-shadow hover:shadow-soft sm:gap-3.5 sm:rounded-[1.25rem] sm:p-4 dark:bg-card/50'>
                    <span className='grid size-9 shrink-0 place-items-center rounded-full bg-tint-mint text-success sm:size-10'>
                      <Icon className='size-5' />
                    </span>
                    <div>
                      <h3 className='font-display text-[0.86rem] font-semibold sm:text-sm'>
                        {t(titleKey)}
                      </h3>
                      <p className='mt-0.5 text-[0.72rem] leading-5 text-muted-foreground sm:text-xs'>
                        {t(copyKey)}
                      </p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────── */}
      <section
        id='faq'
        className='mx-auto max-w-6xl scroll-mt-28 px-4 pb-10 sm:px-6 sm:pb-14 lg:px-8'
      >
        <SectionHeading
          eyebrow={t('landing.sec_faq_eyebrow')}
          title={t('landing.sec_faq_title')}
          actions={
            <Button asChild variant='outline'>
              <Link to='/help-center'>
                {t('landing.sec_faq_cta')} <ArrowRight className='size-4' />
              </Link>
            </Button>
          }
        />
        <div className='mt-5 sm:mt-8'>
          <Faq items={faqs} />
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────── */}
      <section
        id='teach'
        className='mx-auto max-w-6xl scroll-mt-28 px-4 pb-10 sm:px-6 sm:pb-16 lg:px-8'
      >
        <div className='relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[1.6rem] bg-primary px-5 py-9 text-primary-foreground shadow-float sm:flex-row sm:items-center sm:gap-8 sm:rounded-[2rem] sm:px-12 sm:py-12'>
          <div
            aria-hidden
            className='pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-brand/40 blur-3xl'
          />
          <div
            aria-hidden
            className='pointer-events-none absolute inset-0 dot-grid opacity-10'
          />
          <div className='relative max-w-lg'>
            <span className='inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.16em] uppercase'>
              <Sparkles className='size-3.5' /> {t('landing.cta_eyebrow')}
            </span>
            <h2 className='mt-3 font-display text-[1.75rem] leading-[1.1] font-semibold tracking-tight text-balance sm:mt-4 sm:text-[2.6rem]'>
              {t('landing.ready')}
            </h2>
            <p className='mt-2.5 text-[0.82rem] leading-6 opacity-80 sm:mt-3 sm:text-sm'>
              {t('landing.cta_sub')}
            </p>
            <div className='mt-6 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:gap-3'>
              <Button
                asChild
                size='lg'
                className='bg-background text-foreground hover:bg-background/90'
              >
                <Link to='/teachers'>
                  {t('landing.find_teacher')} <ArrowRight className='size-4' />
                </Link>
              </Button>
              <Button
                asChild
                size='lg'
                variant='outline'
                className='border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground'
              >
                <Link to='/sign-up'>{t('landing.teach')}</Link>
              </Button>
            </div>
          </div>
          <img
            src='/images/brand/empty-state.webp'
            alt=''
            aria-hidden
            loading='lazy'
            className='relative hidden w-52 rounded-[1.75rem] sm:block'
          />
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────── */}
      {/* Phones: section menu in a bottom sheet */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side='bottom' className='sm:max-w-none'>
          <SheetHeader className='px-1 text-start'>
            <SheetTitle className='font-display text-xl tracking-tight'>
              {t('landing.explore')}
            </SheetTitle>
            <SheetDescription>{t('landing.explore_sub')}</SheetDescription>
          </SheetHeader>
          <nav className='grid gap-1.5 px-1'>
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className='flex min-h-12 items-center justify-between rounded-[1rem] border border-border/60 bg-card px-4 text-sm font-medium shadow-soft transition-colors active:bg-muted'
              >
                {t(link.key)}
                <ArrowRight className='size-4 text-muted-foreground' />
              </a>
            ))}
          </nav>
          <div className='mt-3 grid gap-2 px-1'>
            <Button
              variant='soft'
              className='h-12 justify-start px-4'
              onClick={() => {
                setMenuOpen(false)
                openInstallSteps()
              }}
            >
              <Download className='size-4' /> {t('install.menu_row')}
            </Button>
            <Button asChild variant='outline' className='h-12'>
              <Link to='/sign-in' onClick={() => setMenuOpen(false)}>
                {t('landing.signin')}
              </Link>
            </Button>
            <Button asChild variant='brand' className='h-12'>
              <Link to='/teachers' onClick={() => setMenuOpen(false)}>
                {t('landing.find_teacher')} <ArrowRight className='size-4' />
              </Link>
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Sticky mobile CTA — thumb-reachable on phones only */}
      <div
        data-mobile-bar
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none sm:hidden',
          atFooter || menuOpen
            ? 'pointer-events-none translate-y-6 opacity-0'
            : 'translate-y-0 opacity-100'
        )}
      >
        <div className='flex items-center gap-2 rounded-full border border-border/70 bg-card/95 p-1.5 shadow-float backdrop-blur-xl'>
          <span className='ps-3.5 text-[0.7rem] leading-4 font-medium text-muted-foreground'>
            {t('landing.from_price')}
            <span className='block text-[0.62rem]'>
              {t('landing.per_lesson_checked')}
            </span>
          </span>
          <Button
            asChild
            size='sm'
            variant='brand'
            className='ms-auto px-4 text-[0.8rem]'
          >
            <Link to='/teachers'>
              {t('landing.find_teacher')} <ArrowRight className='size-3.5' />
            </Link>
          </Button>
        </div>
      </div>

      <footer ref={footerRef} className='border-t border-border/70'>
        <div className='mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-4 pt-10 pb-16 sm:grid-cols-2 sm:px-6 sm:pt-12 sm:pb-12 lg:grid-cols-5 lg:px-8'>
          <div className='col-span-2 lg:col-span-2'>
            <div className='flex items-center gap-2.5'>
              <LogoMark className='size-9' />
              <span className='font-display text-lg font-semibold tracking-tight'>
                Abki
              </span>
            </div>
            <p className='mt-3 max-w-sm text-sm leading-6 text-muted-foreground'>
              {t('landing.brand_line')}
            </p>
            <div className='mt-4 flex flex-wrap gap-2'>
              {[
                'landing.city_addis',
                'landing.format_online',
                'landing.in_person',
              ].map((key) => (
                <span
                  key={key}
                  className='rounded-full bg-tint-lilac px-2.5 py-1 text-[0.68rem] font-semibold text-brand'
                >
                  {t(key)}
                </span>
              ))}
            </div>
            <button
              type='button'
              onClick={openInstallSteps}
              className='mt-4 inline-flex min-h-9 items-center gap-2 rounded-full border border-border/70 bg-card px-3.5 py-1.5 text-[0.78rem] font-semibold text-foreground shadow-soft transition-colors hover:bg-muted active:bg-muted'
            >
              <Download className='size-3.5 text-brand' />
              {t('install.menu_row')}
            </button>
          </div>
          {footerColumns.map((column) => (
            <div key={column.titleKey}>
              <h3 className='text-sm font-semibold'>{t(column.titleKey)}</h3>
              <ul className='mt-3 space-y-2 text-sm text-muted-foreground'>
                {column.links.map((link) => (
                  <li key={link.labelKey}>
                    <Link
                      to={link.to}
                      className='inline-flex min-h-8 items-center transition-colors hover:text-foreground active:text-foreground'
                    >
                      {t(link.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className='text-sm font-semibold'>
              {t('landing.footer_legal')}
            </h3>
            <ul className='mt-3 space-y-2 text-sm text-muted-foreground'>
              <li>
                <a
                  href='/terms'
                  className='inline-flex min-h-8 items-center transition-colors hover:text-foreground active:text-foreground'
                >
                  {t('landing.terms')}
                </a>
              </li>
              <li>
                <a
                  href='/privacy'
                  className='transition-colors hover:text-foreground'
                >
                  {t('landing.privacy')}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className='border-t border-border/70'>
          <p className='mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8'>
            © 2026 Abki · Addis Ababa, Ethiopia · {t('landing.footer_rights')}
          </p>
        </div>
      </footer>
    </main>
  )
}
