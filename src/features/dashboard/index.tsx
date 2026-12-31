import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { AdminDashboard } from './admin'
import { LearnerDashboard } from './learner'
import { ParentDashboard } from './parent'
import { TeacherDashboard } from './teacher'
import { DashboardIntro } from './first-time-welcome'
import { portalForRole } from '@/lib/portals'
import { PortalSwitcher } from '@/components/portal-switcher'

export function Dashboard() {
  const { auth } = useAuthStore()
  const { t } = useI18n()
  const user = auth.user

  const name = user?.name || user?.email.split('@')[0] || t('dash.friend')

  const role = user?.role[0]

  const userKey = user?.accountNo || user?.email || 'signed-in'
  const dashboard =
    role === 'teacher' ? (
      <TeacherDashboard name={name} />
    ) : role === 'parent' ? (
      <ParentDashboard name={name} />
    ) : role === 'admin' || role === 'owner' ? (
      <AdminDashboard name={name} />
    ) : (
      <LearnerDashboard name={name} />
    )
  const portal = portalForRole(role)
  const PortalIcon = portal.icon
  return (
    <>
      <section aria-label={portal.label} className='mx-4 mt-4 rounded-xl border border-border bg-card p-5 sm:mx-6'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='flex items-start gap-3'>
            <span className='grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand'>
              <PortalIcon className='size-5' aria-hidden />
            </span>
            <div>
              <h1 className='text-xl font-semibold tracking-tight'>{portal.label}</h1>
              <p className='mt-0.5 text-sm text-muted-foreground'>{portal.tagline} Welcome, {name}.</p>
            </div>
          </div>
          <PortalSwitcher buttonsOnly />
        </div>
        <nav aria-label={`${portal.label} shortcuts`} className='mt-4 flex flex-wrap gap-2 border-t border-border pt-4'>
          {portal.quickLinks.map((link) => {
            const Icon = link.icon
            return (
              <a key={link.url + link.label} href={link.url}
                className='inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-sm font-medium transition-colors hover:border-brand/40 hover:text-brand'>
                <Icon className='size-4' aria-hidden /> {link.label}
              </a>
            )
          })}
        </nav>
      </section>
      <DashboardIntro userKey={userKey} role={role} />
      {dashboard}
    </>
  )
}
