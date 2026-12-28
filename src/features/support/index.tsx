import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function SupportPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.support_circles'
      descriptionKey='nc.support_desc'
      action={{ label: t('state.go_help'), to: '/help-center' }}
    />
  )
}
