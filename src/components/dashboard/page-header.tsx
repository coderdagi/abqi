import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { PageHero, type HeroArt } from '@/components/dashboard/page-hero'

type PageHeaderProps = {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
  /** When set, the header is framed by the generated page-hero band. */
  art?: HeroArt
}

/**
 * Page-level heading: a soft eyebrow pill, a display-font title and optional
 * actions on the trailing edge. Pass `art` to wrap it in the rounded hero band
 * with the generated brand wash.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
  art,
}: PageHeaderProps) {
  const body = (
    <>
      <div className='min-w-0'>
        {eyebrow ? (
          <p className='mb-3 inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.7rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            <span className='size-1.5 rounded-full bg-brand' />
            {eyebrow}
          </p>
        ) : null}
        <h1 className='font-display text-3xl leading-[1.1] font-semibold tracking-tight sm:text-[2.5rem]'>
          {title}
        </h1>
        {description ? (
          <p className='mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base'>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className='flex flex-wrap items-center gap-2'>{actions}</div>
      ) : null}
    </>
  )

  if (art) {
    return (
      <PageHero
        art={art}
        className={cn('mx-0 mt-0 rounded-[1.75rem]', className)}
      >
        <div className='flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between'>
          {body}
        </div>
      </PageHero>
    )
  }

  return (
    <header
      className={cn(
        'flex flex-col gap-5 pb-2 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      {body}
    </header>
  )
}
