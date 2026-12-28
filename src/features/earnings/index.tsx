import { RealBookingsDashboard } from '@/features/dashboard/real-bookings-dashboard'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { HelpContact } from '@/components/help-contact'

export function EarningsPage() {
  const { t } = useI18n()
  const name = useAuthStore().auth.user?.name || t('dash.friend')
  return (
    <>
      <RealBookingsDashboard name={name} title={t('nav.earnings')} />
      <div className='mx-auto max-w-3xl space-y-2 px-4 pb-8'>
        <p className='text-sm text-muted-foreground'>{t('dash.earnings_note')}</p>
        <HelpContact className='justify-start' />
      </div>
    </>
  )
}
