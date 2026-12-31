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
  return (
    <>
      <section
        aria-label={portal.label}
        className={`mx-4 mt-4 rounded-3xl bg-gradient-to-r p-5 sm:mx-6 ${portal.banner}`}
      >
        <p className='text-2xl font-bold'>
          <span aria-hidden>{portal.emoji}</span> {portal.label}
        </p>
        <p className='mt-1 text-sm opacity-90'>
          {portal.tagline} Welcome, {name}.
        </p>
        <nav aria-label={`${portal.label} shortcuts`} className='mt-4 flex flex-wrap gap-2'>
          {portal.quickLinks.map((link) => (
            <a
              key={link.url + link.label}
              href={link.url}
              className='rounded-full bg-white/20 px-3.5 py-2 text-sm font-semibold backdrop-blur transition hover:bg-white/30'
            >
              <span aria-hidden>{link.emoji}</span> {link.label}
            </a>
          ))}
        </nav>
      </section>
      <div className='mx-4 mt-3 sm:mx-6'>
        <PortalSwitcher />
      </div>
      <DashboardIntro userKey={userKey} role={role} />
      {dashboard}
    </>
  )
}
