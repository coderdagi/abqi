import { useI18n } from '@/lib/i18n'
import { NotConnectedPage } from '@/components/not-connected'

export function OnboardingPage() {
  const { t } = useI18n()
  return (
    <NotConnectedPage
      titleKey='nc.onboarding_title'
      descriptionKey='nc.onboarding_desc'
      action={{ label: t('state.go_dashboard'), to: '/dashboard' }}
    />
  )
}
