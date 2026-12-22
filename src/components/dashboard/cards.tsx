import { type ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { type Tint } from './stat-tile'

const TINT_CLASS: Record<Tint, string> = {
  peach: 'bg-tint-peach',
  lilac: 'bg-tint-lilac',
  mint: 'bg-tint-mint',
  butter: 'bg-tint-butter',
  sky: 'bg-tint-sky',
  blush: 'bg-tint-blush',
}

/* -------------------------------------------------------------------------- */

type SubjectCardProps = {
  title: string
  meta: string
  progress: number
  cover: string
  tint?: Tint
  badge?: string
  className?: string
}

/** Pastel course card with a generated cover thumbnail and progress bar. */
export function SubjectCard({
  title,
  meta,
  progress,
  cover,
  tint = 'lilac',
  badge,
  className,
}: SubjectCardProps) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-[1.5rem] p-4 text-on-tint transition-transform duration-300 hover:-translate-y-1',
        TINT_CLASS[tint],
        className
      )}
    >
      <div className='flex items-start gap-3.5'>
        <img
          src={cover}
          alt=''
          aria-hidden
          loading='lazy'
          className='size-14 shrink-0 rounded-2xl object-cover shadow-soft ring-1 ring-black/5 dark:ring-white/10'
        />
        <div className='min-w-0 flex-1'>
          <div className='flex items-start justify-between gap-2'>
            <p className='truncate font-display text-[1.05rem] font-semibold tracking-tight'>
              {title}
            </p>
            {badge ? (
              <span className='rounded-full bg-white/55 px-2 py-0.5 text-[0.65rem] font-semibold whitespace-nowrap dark:bg-white/10'>
                {badge}
              </span>
            ) : null}
          </div>
          <p className='mt-1 text-xs text-on-tint-muted'>{meta}</p>
        </div>
      </div>
      <div className='mt-5'>
        <div className='mb-1.5 flex items-center justify-between text-[0.7rem] font-medium text-on-tint-muted'>
          <span>Mastery</span>
          <span className='tabular-nums'>{progress}%</span>
        </div>
        <div className='h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15'>
          <div
            className='h-full rounded-full bg-on-tint/80 transition-[width] duration-700'
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */

type LessonHeroProps = {
  kicker: string
  title: string
  subtitle: string
  status?: string
  meta?: ReactNode
  action?: ReactNode
  image?: string
  className?: string
}

/** Ink-coloured hero card for the next lesson (inverts automatically in dark). */
export function LessonHero({
  kicker,
  title,
  subtitle,
  status,
  meta,
  action,
  image,
  className,
}: LessonHeroProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[1.75rem] bg-primary p-6 text-primary-foreground shadow-float sm:p-7',
        className
      )}
    >
      <div
        aria-hidden
        className='pointer-events-none absolute -end-16 -top-20 size-56 rounded-full bg-brand/35 blur-3xl'
      />
      <div className='relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between'>
        <div className='min-w-0'>
          <div className='flex flex-wrap items-center gap-2'>
            <p className='text-xs font-semibold tracking-[0.14em] uppercase opacity-70'>
              {kicker}
            </p>
            {status ? (
              <span className='rounded-full bg-primary-foreground/15 px-2.5 py-1 text-[0.7rem] font-semibold'>
                {status}
              </span>
            ) : null}
          </div>
          <h2 className='mt-3 font-display text-2xl leading-tight font-semibold sm:text-[1.75rem]'>
            {title}
          </h2>
          <p className='mt-1.5 text-sm opacity-75'>{subtitle}</p>
          {meta ? (
            <div className='mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-primary-foreground/20 pt-4 text-sm opacity-90'>
              {meta}
            </div>
          ) : null}
        </div>
        <div className='flex shrink-0 items-center gap-3'>
          {image ? (
            <img
              src={image}
              alt=''
              aria-hidden
              className='hidden size-24 rounded-3xl object-cover ring-1 ring-primary-foreground/20 sm:block'
            />
          ) : null}
          {action}
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */

type NoteCardProps = {
  icon?: LucideIcon
  title: string
  children: ReactNode
  tint?: Tint
  action?: ReactNode
  className?: string
}

/** Sticky-note style card for tips, momentum nudges and feedback. */
export function NoteCard({
  icon: Icon,
  title,
  children,
  tint = 'butter',
  action,
  className,
}: NoteCardProps) {
  return (
    <div
      className={cn(
        'rounded-[1.5rem] p-5 text-on-tint shadow-soft',
        TINT_CLASS[tint],
        className
      )}
    >
      <p className='flex items-center gap-2 font-display text-[1rem] font-semibold tracking-tight'>
        {Icon ? <Icon className='size-4' /> : null}
        {title}
      </p>
      <div className='mt-2 text-sm leading-6 text-on-tint-muted'>
        {children}
      </div>
      {action ? <div className='mt-4'>{action}</div> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

type ListRowProps = {
  icon?: LucideIcon
  title: ReactNode
  meta?: ReactNode
  hint?: ReactNode
  trailing?: ReactNode
  className?: string
}

/** Ledger-style row used for schedules, approvals and payments. */
export function ListRow({
  icon: Icon,
  title,
  meta,
  hint,
  trailing,
  className,
}: ListRowProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl bg-muted/45 p-3.5 transition-colors hover:bg-muted/70',
        className
      )}
    >
      {Icon ? (
        <span className='grid size-9 shrink-0 place-items-center rounded-full bg-card text-brand shadow-soft'>
          <Icon className='size-4' />
        </span>
      ) : null}
      <div className='min-w-0 flex-1'>
        <p className='truncate text-sm font-medium'>{title}</p>
        {meta ? (
          <p className='mt-0.5 text-xs text-muted-foreground'>{meta}</p>
        ) : null}
        {hint ? <p className='mt-1 text-xs'>{hint}</p> : null}
      </div>
      {trailing ? <div className='shrink-0'>{trailing}</div> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

export function StatusBadge({
  tone = 'muted',
  children,
}: {
  tone?: 'muted' | 'success' | 'warning' | 'danger' | 'lilac'
  children: ReactNode
}) {
  const toneClass = {
    muted: 'bg-muted text-muted-foreground',
    success: 'bg-tint-mint text-success',
    warning: 'bg-tint-butter text-warning',
    danger: 'bg-destructive/10 text-destructive',
    lilac: 'bg-tint-lilac text-brand',
  }[tone]

  return (
    <Badge variant='outline' className={cn('border-transparent', toneClass)}>
      {children}
    </Badge>
  )
}
