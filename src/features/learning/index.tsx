import { RealBookingsDashboard } from '@/features/dashboard/real-bookings-dashboard'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { HelpContact } from '@/components/help-contact'

export function LearningPreview() {
  const { t } = useI18n()
  const name = useAuthStore().auth.user?.name || t('dash.friend')
  return (
    <>
      <RealBookingsDashboard name={name} title={t('dash.learning_title')} />
      <div className='mx-auto max-w-3xl space-y-2 px-4 pb-8'>
        <p className='text-sm text-muted-foreground'>{t('dash.learning_note')}</p>
        <HelpContact className='justify-start' />
      </div>
    </>
  )
}
