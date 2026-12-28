import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function Tasks() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.tasks'
      descriptionKey='nc.tasks_desc'
      action={{ label: t('state.go_bookings'), to: '/bookings' }}
    />
  )
}
