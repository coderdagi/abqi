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
        'flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className='max-w-2xl'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase shadow-soft'>
          <span className='size-1.5 rounded-full bg-brand' />
          {eyebrow}
        </p>
        <h2 className='mt-4 font-display text-3xl leading-[1.1] font-semibold tracking-tight sm:text-[2.6rem]'>
          {title}
        </h2>
        {description ? (
          <p className='mt-3 text-sm leading-7 text-muted-foreground sm:text-base'>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className='flex shrink-0 flex-wrap items-center gap-2'>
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
              className='flex w-full items-center justify-between gap-4 rounded-[1.1rem] px-4 py-3 text-start'
            >
              <span className='font-display text-[0.95rem] font-semibold tracking-tight'>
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
              aria-hidden={!expanded}
              className={cn(
                'grid transition-all duration-300 ease-out motion-reduce:transition-none',
                expanded
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0'
              )}
            >
              <p className='overflow-hidden px-4 pb-3 text-sm leading-6 text-muted-foreground'>
                {t(item.aKey)}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
