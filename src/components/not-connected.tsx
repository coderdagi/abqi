import { Construction } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { EmptyState, type EmptyStateAction } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

/**
 * Honest "not connected yet" page (no demo data): translated title and
 * explanation, one next-action button, and the tap-to-call help line via
 * the shared EmptyState. Pass i18n keys, not hard-coded English.
 */
export function NotConnectedPage({
  titleKey,
  descriptionKey,
  action,
  secondaryAction,
}: {
  titleKey: string
  descriptionKey: string
  action?: EmptyStateAction
  secondaryAction?: EmptyStateAction
}) {
  const { t } = useI18n()
  return (
    <>
      <Header />
      <Main>
        <EmptyState
          icon={Construction}
          title={t(titleKey)}
          description={`${t(descriptionKey)} ${t('state.not_connected_note')}`}
          action={
            action ?? { label: t('state.find_teacher'), to: '/teachers' }
          }
          secondaryAction={
            secondaryAction ?? {
              label: t('state.go_dashboard'),
              to: '/dashboard',
            }
          }
          className='mx-auto max-w-2xl'
        />
      </Main>
    </>
  )
}
