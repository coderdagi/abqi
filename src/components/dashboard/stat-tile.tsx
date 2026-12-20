import { type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Tint = 'peach' | 'lilac' | 'mint' | 'butter' | 'sky' | 'blush'

const TINT_CLASS: Record<Tint, string> = {
  peach: 'bg-tint-peach',
  lilac: 'bg-tint-lilac',
  mint: 'bg-tint-mint',
  butter: 'bg-tint-butter',
  sky: 'bg-tint-sky',
  blush: 'bg-tint-blush',
}

type StatTileProps = {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: LucideIcon
  tint?: Tint
  className?: string
}

/**
 * Pastel stat tile — the building block of every dashboard hero row.
 * Colours come from the theme, so the tile adapts to light and dark.
 */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tint = 'lilac',
  className,
}: StatTileProps) {
  return (
    <div
      className={cn(
        'group relative flex flex-col justify-between gap-5 overflow-hidden rounded-[1.5rem] p-5 text-on-tint transition-transform duration-300 hover:-translate-y-0.5',
        TINT_CLASS[tint],
        className
      )}
    >
      <div
        aria-hidden
        className='pointer-events-none absolute -end-10 -top-12 size-28 rounded-full bg-white/25 blur-2xl dark:bg-white/5'
      />
      <div className='relative flex items-start justify-between gap-3'>
        <p className='text-sm font-medium text-on-tint-muted'>{label}</p>
        {Icon ? (
          <span className='grid size-9 shrink-0 place-items-center rounded-full bg-white/45 text-on-tint shadow-soft dark:bg-white/10'>
            <Icon className='size-[1.05rem]' />
          </span>
        ) : null}
      </div>
      <div className='relative'>
        <p className='font-display text-[1.9rem] leading-none font-semibold tracking-tight'>
          {value}
        </p>
        {hint ? (
          <p className='mt-2 text-xs leading-5 text-on-tint-muted'>{hint}</p>
        ) : null}
      </div>
    </div>
  )
}
