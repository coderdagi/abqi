import { Check, Globe } from 'lucide-react'
import { LANGS, useI18n, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type LanguageSwitcherProps = {
  className?: string
  /** Icon-only trigger — used in tight headers. */
  compact?: boolean
  /** Show every language inline as pills (settings page). */
  variant?: 'dropdown' | 'pills'
  align?: 'start' | 'end'
}

/**
 * Interface language picker.
 *
 * Every language is listed in its own script (አማርኛ, Afaan Oromoo, العربية…),
 * which is what people look for — nobody searches for "Oromo" in a list written
 * in English. Picking a right-to-left language flips `<html dir>` immediately.
 */
export function LanguageSwitcher({
  className,
  compact = false,
  variant = 'dropdown',
  align = 'end',
}: LanguageSwitcherProps) {
  const { lang, setLang, t } = useI18n()
  const current = LANGS.find((item) => item.code === lang) ?? LANGS[0]

  if (variant === 'pills') {
    return (
      <div
        role='radiogroup'
        aria-label={t('common.language')}
        className={cn('flex flex-wrap gap-2', className)}
      >
        {LANGS.map((item) => {
          const active = item.code === lang
          return (
            <button
              key={item.code}
              type='button'
              role='radio'
              aria-checked={active}
              onClick={() => setLang(item.code as Lang)}
              className={cn(
                'inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors',
                active
                  ? 'border-brand/50 bg-brand-soft/60 font-semibold text-brand'
                  : 'border-border/70 bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {active ? (
                <Check className='size-3.5' aria-hidden />
              ) : (
                <span
                  aria-hidden
                  className='grid size-3.5 place-items-center rounded-full border border-current/30'
                />
              )}
              <span>{item.native}</span>
              <span className='text-[0.65rem] text-muted-foreground'>
                {item.name}
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type='button'
          aria-label={`${t('common.language')}: ${current.native}`}
          title={`${t('common.language')}: ${current.native}`}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-card/80 text-foreground shadow-soft transition-colors hover:bg-accent',
            compact ? 'size-10 justify-center' : 'h-10 ps-3 pe-3',
            className
          )}
        >
          <Globe className='size-[1.15rem]' aria-hidden />
          {compact ? (
            <span className='sr-only'>{current.native}</span>
          ) : (
            <span className='text-sm font-medium'>{current.native}</span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className='w-56'>
        <DropdownMenuLabel className='text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase'>
          {t('common.language')}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGS.map((item) => {
          const active = item.code === lang
          return (
            <DropdownMenuItem
              key={item.code}
              onSelect={() => setLang(item.code as Lang)}
              className='gap-2'
            >
              <span className='flex min-w-0 flex-1 flex-col'>
                <span className='truncate text-sm font-medium'>
                  {item.native}
                </span>
                <span className='truncate text-[0.68rem] text-muted-foreground'>
                  {item.name}
                  {item.dir === 'rtl' ? ' · RTL' : ''}
                </span>
              </span>
              {active ? (
                <Check className='size-4 text-brand' aria-hidden />
              ) : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
