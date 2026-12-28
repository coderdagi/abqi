import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function NeedsPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.learning_requests'
      descriptionKey='nc.needs_desc'
      action={{ label: t('state.find_teacher'), to: '/teachers' }}
    />
  )
}
