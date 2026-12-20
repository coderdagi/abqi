import { useAuthStore } from '@/stores/auth-store'
import { getDemoAccount } from '@/lib/demo-accounts'
import { AdminDashboard } from './admin'
import { LearnerDashboard } from './learner'
import { ParentDashboard } from './parent'
import { TeacherDashboard } from './teacher'

export function Dashboard() {
  const { auth } = useAuthStore()
  const user = auth.user
  const demoAccount = user ? getDemoAccount(user.email) : undefined

  const name = demoAccount
    ? demoAccount.name
    : (user?.email.split('@')[0] ?? 'Hana')

  const role = user?.role[0]

  if (role === 'teacher') return <TeacherDashboard name={name} />
  if (role === 'parent') return <ParentDashboard name={name} />
  if (role === 'admin' || role === 'owner')
    return <AdminDashboard name={name} />
  return <LearnerDashboard name={name} />
}
