import { type SVGProps } from 'react'
import { cn } from '@/lib/utils'

export function Logo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      id='abqi-logo'
      viewBox='0 0 24 24'
      xmlns='http://www.w3.org/2000/svg'
      height='24'
      width='24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      className={cn('size-6', className)}
      {...props}
    >
      <title>Abqi</title>
      <path d='M5 19 10.2 5h3.6L19 19M7.4 13h9.2' />
    </svg>
  )
}

/**
 * Rendered brand mark (generated artwork).
 * The artwork already includes its own squircle tile, so we only soften the
 * corners and let it sit on any background — light or dark.
 */
export function LogoMark({
  className,
  alt = '',
}: {
  className?: string
  alt?: string
}) {
  const cls = cn('size-9 shrink-0 object-contain select-none', className)
  return (
    <>
      <img src='/brand/abqi-icon.svg' alt={alt} aria-hidden={alt === '' ? true : undefined} draggable={false} className={cn(cls, 'dark:hidden')} />
      <img src='/brand/abqi-icon-dark.svg' alt='' aria-hidden draggable={false} className={cn(cls, 'hidden dark:block')} />
    </>
  )
}

/** Logo lockup used on marketing + auth screens. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark className='size-9' />
      <span className='font-display text-lg font-semibold tracking-tight'>
        Abqi
      </span>
    </span>
  )
}
