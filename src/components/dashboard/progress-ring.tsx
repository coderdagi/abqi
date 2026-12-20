import { cn } from '@/lib/utils'

type ProgressRingProps = {
  value: number
  size?: number
  strokeWidth?: number
  className?: string
  label?: string
  caption?: string
  color?: string
}

/**
 * Compact SVG progress ring used on dashboards and progress cards.
 */
export function ProgressRing({
  value,
  size = 96,
  strokeWidth = 9,
  className,
  label,
  caption,
  color = 'var(--brand)',
}: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, value))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const dash = (clamped / 100) * circumference

  return (
    <div className={cn('flex items-center gap-4', className)}>
      <div className='relative' style={{ width: size, height: size }}>
        <svg width={size} height={size} className='-rotate-90'>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill='none'
            stroke='var(--border)'
            strokeWidth={strokeWidth}
            opacity={0.7}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill='none'
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap='round'
            strokeDasharray={`${dash} ${circumference - dash}`}
            className='transition-[stroke-dasharray] duration-700 ease-out'
          />
        </svg>
        <span className='absolute inset-0 grid place-items-center'>
          <span className='font-display text-lg font-semibold tracking-tight tabular-nums'>
            {Math.round(clamped)}%
          </span>
        </span>
      </div>
      {label || caption ? (
        <div className='min-w-0'>
          {label ? <p className='font-medium'>{label}</p> : null}
          {caption ? (
            <p className='mt-0.5 text-xs leading-5 text-muted-foreground'>
              {caption}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
