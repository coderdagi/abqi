import z from 'zod'
import { createFileRoute, Link } from '@tanstack/react-router'
import { PublicTeachersPage } from '@/features/teachers'
import { useI18n } from '@/lib/i18n'
import { usePageMeta } from '@/lib/seo'

/**
 * Public teacher discovery (Phase 3, P1-6): anyone can browse and view
 * teacher profiles without an account. Booking, contact and messaging stay
 * behind sign-in. `?subject=Physics` pre-fills the filter,
 * `?teacher=<id>` opens a profile.
 */
const discoverSearchSchema = z.object({
  subject: z.string().optional().catch(undefined),
  teacher: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/discover')({
  validateSearch: discoverSearchSchema,
  component: DiscoverPage,
})

function DiscoverPage() {
  const { t } = useI18n()
  usePageMeta(
    'Find teachers & trainers in Ethiopia — Abqi',
    'Browse Abqi teachers and skills trainers by subject, level, language, price and availability. Check each profile’s verification badge before booking.',
    '/discover'
  )
  return (
    <div className='min-h-svh bg-background text-foreground'>
      <header className='mx-auto flex w-full max-w-[92rem] flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:px-8'>
        <Link to='/' className='font-display text-xl font-semibold'>
          Abqi
        </Link>
        <nav className='flex items-center gap-4 text-sm'>
          <Link to='/terms' className='underline'>
            {t('landing.terms')}
          </Link>
          <Link to='/privacy' className='underline'>
            {t('landing.privacy')}
          </Link>
          <Link to='/sign-in' className='font-medium text-primary underline'>
            {t('landing.signin')}
          </Link>
        </nav>
      </header>
      <PublicTeachersPage />
    </div>
  )
}
