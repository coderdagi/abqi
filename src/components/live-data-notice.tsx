import { useI18n } from '@/lib/i18n'
import type { LiveStatus } from '@/lib/use-live'
import { Button } from '@/components/ui/button'

/**
 * Honest state for screens backed by the optional Express API: when it is
 * not configured or unreachable (and demo mode is off) the screen shows
 * this notice with a retry instead of seed rows presented as real data.
 */
export function LiveDataNotice({
  status,
  retry,
}: {
  status: LiveStatus
  retry: () => void
}) {
  const { t } = useI18n()
  if (status === 'ready' || status === 'loading') return null
  return (
    <div
      role='alert'
      className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/50 bg-warning/10 px-4 py-3 text-sm'
    >
      <p>
        {status === 'demo' ? t('phase3.demo_data') : t('phase3.api_unavailable')}
      </p>
      {status === 'error' && (
        <Button size='sm' variant='outline' onClick={retry}>
          {t('phase3.retry')}
        </Button>
      )}
    </div>
  )
}

/** Banner for starter-template demo routes kept only until deletion. */
export function DemoRouteBanner() {
  const { t } = useI18n()
  return (
    <div
      role='alert'
      className='bg-warning px-4 py-2 text-center text-sm font-medium text-black'
    >
      {t('phase3.demo_route')}
    </div>
  )
}
