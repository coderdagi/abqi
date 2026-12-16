import { useI18n, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const OPTIONS: { value: Lang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'am', label: 'አማርኛ' },
]

export function LanguageSwitcher({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  const { lang, setLang } = useI18n()

  return (
    <div
      role='radiogroup'
      aria-label='Language'
      className={cn(
        'inline-flex rounded-full border border-border p-1',
        className
      )}
    >
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type='button'
          role='radio'
          aria-checked={lang === opt.value}
          onClick={() => setLang(opt.value)}
          className={cn(
            'rounded-full px-3 text-sm font-medium transition-colors',
            compact && 'px-2.5 text-xs',
            lang === opt.value
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
