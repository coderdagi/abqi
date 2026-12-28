import { useI18n } from '@/lib/i18n'

/**
 * First tab stop on every shell (authenticated, landing, auth).
 * Targets `#content`, which Main / the landing hero / the auth form panel
 * render with tabIndex={-1} so focus actually moves past the navigation.
 */
export function SkipToMain() {
  const { t } = useI18n()
  return (
    <a
      className='fixed inset-s-4 top-4 z-[999] -translate-y-24 rounded-full bg-primary px-4 py-2 text-sm font-medium whitespace-nowrap text-primary-foreground opacity-95 shadow-sm transition hover:bg-primary/90 focus:translate-y-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
      href='#content'
    >
      {t('common.skip_to_content')}
    </a>
  )
}
