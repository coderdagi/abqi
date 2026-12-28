import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function CoursesPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nav.courses'
      descriptionKey='nc.courses_desc'
      action={{ label: t('state.find_teacher'), to: '/teachers' }}
    />
  )
}
