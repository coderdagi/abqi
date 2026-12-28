import { Telescope } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { EmptyState } from '@/components/empty-state'

export function ComingSoon() {
  const { t } = useI18n()
  return (
    <div className='aurora grid min-h-svh place-items-center px-6'>
      <div className='w-full max-w-md'>
        <img
          src='/images/brand/empty-state.webp'
          alt=''
          aria-hidden
          className='mx-auto mb-4 w-40 rounded-[1.5rem]'
        />
        <p className='mb-3 text-center'>
          <span className='inline-flex items-center gap-2 rounded-full bg-tint-lilac px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-brand uppercase'>
            <Telescope className='size-3.5' /> {t('common.coming_soon')}
          </span>
        </p>
        <EmptyState
          title={t('soon.title')}
          description={t('soon.sub')}
          action={{ label: t('state.go_bookings'), to: '/bookings' }}
          secondaryAction={{
            label: t('state.go_dashboard'),
            to: '/dashboard',
          }}
          className='bg-card/70'
        />
      </div>
    </div>
  )
}
