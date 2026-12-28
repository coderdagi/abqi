import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * Fades a block in the first time it scrolls into view. Purely decorative:
 * content renders immediately for crawlers and reduced-motion users.
 */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  // Start visible when the browser has no IntersectionObserver (or SSR).
  const [shown, setShown] = useState(
    () => typeof IntersectionObserver === 'undefined'
  )

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShown(true)
            observer.disconnect()
          }
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.12 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn(
        'transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none',
        shown
          ? 'translate-y-0 opacity-100'
          : 'translate-y-6 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100',
        className
      )}
    >
      {children}
    </div>
  )
}

/**
 * Card rows that become swipeable rails on phones and a grid from `sm` up:
 * one column of full-height cards would push the page to several screens, a
 * snap rail keeps the rhythm and shows there is more without a scrollbar.
 */
export function Rail({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        '-mx-4 no-scrollbar flex min-w-0 snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:mx-0 sm:grid sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0',
        className
      )}
    >
      {children}
    </div>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow: string
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-5',
        className
      )}
    >
      <div className='max-w-2xl'>
        <p className='inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-2.5 py-1 text-[0.62rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase shadow-soft sm:gap-2 sm:px-3 sm:text-[0.68rem] sm:tracking-[0.16em]'>
          <span className='size-1.5 rounded-full bg-brand' />
          {eyebrow}
        </p>
        <h2 className='mt-3 font-display text-[1.7rem] leading-[1.08] font-semibold tracking-tight text-balance sm:mt-4 sm:text-[2.6rem]'>
          {title}
        </h2>
        {description ? (
          <p className='mt-2.5 text-[0.82rem] leading-6 text-muted-foreground sm:mt-3 sm:text-base sm:leading-7'>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className='flex shrink-0 flex-wrap items-center gap-2 max-sm:[&>*]:w-full'>
          {actions}
        </div>
      ) : null}
    </div>
  )
}

export function Faq({ items }: { items: { qKey: string; aKey: string }[] }) {
  const [open, setOpen] = useState<number | null>(0)
  const { t } = useI18n()

  return (
    <div className='grid gap-3 lg:grid-cols-2'>
      {items.map((item, index) => {
        const expanded = open === index
        return (
          <div
            key={item.qKey}
            className={cn(
              'rounded-[1.35rem] border bg-card/80 p-1.5 backdrop-blur transition-shadow',
              expanded
                ? 'border-brand/30 shadow-card'
                : 'border-border/60 shadow-soft'
            )}
          >
            <button
              type='button'
              onClick={() => setOpen(expanded ? null : index)}
              aria-expanded={expanded}
              aria-controls={`faq-panel-${index}`}
              id={`faq-button-${index}`}
              className='flex min-h-12 w-full items-center justify-between gap-3 rounded-[1.1rem] px-3.5 py-3 text-start active:bg-muted/50 sm:gap-4 sm:px-4'
            >
              <span className='font-display text-[0.85rem] leading-5 font-semibold tracking-tight sm:text-[0.95rem]'>
                {t(item.qKey)}
              </span>
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full transition-colors',
                  expanded
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                {expanded ? (
                  <Minus className='size-3.5' />
                ) : (
                  <Plus className='size-3.5' />
                )}
              </span>
            </button>
            <div
              id={`faq-panel-${index}`}
              role='region'
              aria-labelledby={`faq-button-${index}`}
              aria-hidden={!expanded}
              className={cn(
                'grid transition-all duration-300 ease-out motion-reduce:transition-none',
                expanded
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0'
              )}
            >
              <p className='overflow-hidden px-3.5 pb-3.5 text-[0.8rem] leading-6 text-muted-foreground sm:px-4 sm:text-sm'>
                {t(item.aKey)}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
