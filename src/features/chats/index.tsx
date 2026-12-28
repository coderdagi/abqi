import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function Chats() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.chats'
      descriptionKey='nc.chats_desc'
      action={{ label: t('state.go_bookings'), to: '/bookings' }}
    />
  )
}
