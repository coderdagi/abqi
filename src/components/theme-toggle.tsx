import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/theme-provider'

/**
 * One-tap light/dark switch. The sun and moon cross-fade in place, so the
 * control keeps a compact, circular footprint wherever it is used.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <button
      type='button'
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className={cn(
        'relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border/70 bg-card/80 text-foreground shadow-soft transition-colors hover:bg-accent',
        className
      )}
    >
      <Sun
        aria-hidden
        className={cn(
          'absolute size-[1.15rem] transition-all duration-300',
          isDark
            ? 'scale-50 rotate-90 opacity-0'
            : 'scale-100 rotate-0 opacity-100'
        )}
      />
      <Moon
        aria-hidden
        className={cn(
          'absolute size-[1.15rem] transition-all duration-300',
          isDark
            ? 'scale-100 rotate-0 opacity-100'
            : 'scale-50 -rotate-90 opacity-0'
        )}
      />
      <span className='sr-only'>Toggle theme</span>
    </button>
  )
}
