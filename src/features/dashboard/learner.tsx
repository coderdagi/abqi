import { useI18n } from '@/lib/i18n'
import { RealBookingsDashboard } from './real-bookings-dashboard'

export function LearnerDashboard({ name }: { name: string }) {
  const { t } = useI18n()
  return <RealBookingsDashboard name={name} title={t('dash.welcome')} />
}
