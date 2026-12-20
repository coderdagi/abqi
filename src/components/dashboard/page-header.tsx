import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type PageHeaderProps = {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

/**
 * Page-level heading used by the role dashboards: a soft eyebrow pill, a
 * display-font greeting and optional actions on the trailing edge.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-5 pb-2 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className='min-w-0'>
        {eyebrow ? (
          <p className='mb-3 inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.7rem] font-semibold tracking-[0.14em] uppercase text-muted-foreground shadow-soft'>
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
    </header>
  )
}
