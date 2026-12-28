import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function Apps() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.apps'
      descriptionKey='nc.apps_desc'
      action={{ label: t('state.go_dashboard'), to: '/dashboard' }}
    />
  )
}
