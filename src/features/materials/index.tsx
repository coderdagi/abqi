import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function MaterialsPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.materials'
      descriptionKey='nc.materials_desc'
      action={{ label: t('state.go_lessons'), to: '/lessons' }}
    />
  )
}
