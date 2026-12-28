import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function DocumentsPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.documents'
      descriptionKey='nc.documents_desc'
      action={{ label: t('state.go_lessons'), to: '/lessons' }}
    />
  )
}
