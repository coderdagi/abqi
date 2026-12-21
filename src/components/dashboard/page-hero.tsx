import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type HeroArt = 'learning' | 'family' | 'teaching' | 'operations'

const ART_SRC: Record<HeroArt, string> = {
  learning: '/images/brand/wash-learning.webp',
  family: '/images/brand/wash-family.webp',
  teaching: '/images/brand/wash-teaching.webp',
  operations: '/images/brand/wash-operations.webp',
}

/** Soft colour bloom that sits behind the copy, one per audience. */
const ART_BLOOM: Record<HeroArt, string> = {
  learning: 'bg-tint-lilac',
  family: 'bg-tint-peach',
  teaching: 'bg-tint-mint',
  operations: 'bg-tint-sky',
}

type PageHeroProps = {
  /** Which piece of generated brand art sits on the trailing edge. */
  art?: HeroArt
  children: ReactNode
  className?: string
}

/**
 * Rounded hero band that opens every inner page.
 *
 * The page keeps doing its own header markup (eyebrow pill, display title,
 * description, actions) — this component only supplies the floating panel,
 * the generated wash art and the colour bloom so every role's pages share one
 * visual language with the dashboards and the landing page.
 */
export function PageHero({
  art = 'learning',
  children,
  className,
}: PageHeroProps) {
  return (
    <header
      className={cn(
        'relative isolate mx-3 mt-3 overflow-hidden rounded-[1.75rem] border border-border/60 bg-card/85 shadow-soft backdrop-blur sm:mx-6 lg:mx-8',
        className
      )}
    >
      <img
        src={ART_SRC[art]}
        alt=''
        aria-hidden
        className='pointer-events-none absolute inset-y-0 end-0 h-full w-1/2 [mask-image:linear-gradient(to_right,transparent,black_45%)] object-cover opacity-55 sm:w-[78%] sm:opacity-90 rtl:[mask-image:linear-gradient(to_left,transparent,black_45%)] dark:opacity-25'
      />
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute end-8 -top-24 size-56 rounded-full opacity-70 blur-3xl',
          ART_BLOOM[art]
        )}
      />
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 bg-gradient-to-r from-card via-card/90 to-card/45 sm:via-card/80 sm:to-transparent rtl:bg-gradient-to-l'
      />
      <div className='relative z-10 px-4 py-5 sm:px-7 sm:py-6 lg:px-8'>
        {children}
      </div>
    </header>
  )
}
