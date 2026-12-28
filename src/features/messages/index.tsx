import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function MessagesPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.messages'
      descriptionKey='nc.messages_desc'
      action={{ label: t('state.go_bookings'), to: '/bookings' }}
    />
  )
}
