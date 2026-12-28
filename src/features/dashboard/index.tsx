import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { AdminDashboard } from './admin'
import { LearnerDashboard } from './learner'
import { ParentDashboard } from './parent'
import { TeacherDashboard } from './teacher'
import { DashboardIntro } from './first-time-welcome'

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
  return (
    <>
      <DashboardIntro userKey={userKey} role={role} />
      {dashboard}
    </>
  )
}
