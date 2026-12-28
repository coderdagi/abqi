import { Link } from '@tanstack/react-router'
import { Sparkles, Star } from 'lucide-react'
import { LogoMark } from '@/assets/logo'
import { useI18n } from '@/lib/i18n'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { SkipToMain } from '@/components/skip-to-main'

type AuthLayoutProps = {
  children: React.ReactNode
}

/**
 * Split auth shell: generated art panel on the wide screen, form on the right.
 * Both themes are first class — the artwork swaps with the theme.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useI18n()
  return (
    <div className='relative grid min-h-svh lg:grid-cols-[1.02fr_1fr]'>
      <SkipToMain />
      <div className='absolute end-4 top-4 z-30 flex items-center gap-2 sm:end-6 sm:top-6'>
        <LanguageSwitcher />
        <ThemeToggle />
      </div>

      {/* Art panel */}
      <aside className='relative hidden overflow-hidden bg-tint-lilac lg:block'>
        <img
          src='/images/brand/auth-light.webp'
          alt=''
          aria-hidden
          decoding='async'
          fetchPriority='low'
          className='absolute inset-0 size-full object-cover dark:hidden'
        />
        <img
          src='/images/brand/auth-dark.webp'
          alt=''
          aria-hidden
          decoding='async'
          fetchPriority='low'
          className='absolute inset-0 hidden size-full object-cover dark:block'
        />
        <div className='relative flex h-full flex-col justify-between p-10 xl:p-14'>
          <Link to='/' className='flex items-center gap-3'>
            <LogoMark className='size-11' />
            <span className='font-display text-xl font-semibold tracking-tight'>
              Abqi
            </span>
          </Link>

          <div className='max-w-sm'>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/70 px-3 py-1 text-[0.7rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase backdrop-blur'>
              <Sparkles className='size-3.5 text-brand' />{' '}
              {t('auth.layout_badge')}
            </p>
            <h2 className='mt-5 font-display text-[2.6rem] leading-[1.05] font-semibold tracking-tight'>
              {t('auth.layout_title_1')}
              <br />
              <span className='text-gradient'>{t('auth.layout_title_2')}</span>
            </h2>
            <p className='mt-4 text-sm leading-6 text-muted-foreground'>
              {t('auth.layout_sub')}
            </p>
          </div>

          <div className='flex items-center gap-3 rounded-2xl border border-border/60 bg-card/70 p-3.5 backdrop-blur-md'>
            <span className='grid size-10 shrink-0 place-items-center rounded-full bg-tint-butter text-warning'>
              <Star className='size-4 fill-current' />
            </span>
            <div className='min-w-0 text-xs leading-5'>
              <p className='font-semibold'>{t('auth.quote')}</p>
              <p className='text-muted-foreground'>{t('auth.quote_by')}</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Form panel */}
      <main id='content' tabIndex={-1} className='aurora flex min-h-svh items-center justify-center px-4 py-12 sm:px-8'>
        <div className='w-full max-w-[26rem]'>
          <Link to='/' className='mb-8 flex items-center gap-2.5 lg:hidden'>
            <LogoMark className='size-10' />
            <span className='font-display text-lg font-semibold tracking-tight'>
              Abqi
            </span>
          </Link>
          {children}
        </div>
      </main>
    </div>
  )
}
