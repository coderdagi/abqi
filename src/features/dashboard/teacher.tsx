import { useI18n } from '@/lib/i18n'
import { RealBookingsDashboard } from './real-bookings-dashboard'

export function TeacherDashboard({ name }: { name: string }) {
  const { t } = useI18n()
  return <RealBookingsDashboard name={name} title={t('dash.teacher_title')} />
}
