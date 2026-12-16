import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { currentUserIsAdmin } from '@/lib/current-user'
import { getDemoAccount } from '@/lib/demo-accounts'
import { cn } from '@/lib/utils'

const sectionBase =
  'whitespace-nowrap rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground'
const sectionActive = 'bg-primary text-primary-foreground font-medium'

const sections = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/teachers', label: 'Teachers' },
  { to: '/admin/payments', label: 'Payments' },
  { to: '/admin/bookings', label: 'Bookings' },
  { to: '/admin/rides', label: 'Rides' },
  { to: '/admin/payouts', label: 'Payouts' },
  { to: '/users', label: 'Users' },
  { to: '/admin/subjects', label: 'Subjects & exams' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/audit', label: 'Audit' },
]

export const Route = createFileRoute('/_authenticated/admin')({
  beforeLoad: () => {
    // Spec §2: only admin and owner may open the admin section.
    if (!currentUserIsAdmin()) {
      throw redirect({ to: '/403' })
    }
  },
  component: AdminLayout,
})

function AdminLayout() {
  const user = useAuthStore((state) => state.auth.user)
  const isOwner = getDemoAccount(user?.email ?? '')?.role === 'owner'

  return (
    <div className='min-h-svh'>
      <nav
        className='flex gap-1 overflow-x-auto border-b bg-background/90 px-4 py-2 backdrop-blur sm:px-6 lg:px-10'
        aria-label='Admin sections'
      >
        {sections.map((section) => (
          <Link
            key={section.to}
            to={section.to}
            activeOptions={section.end ? { exact: true } : undefined}
            className={sectionBase}
            activeProps={{ className: cn(sectionBase, sectionActive) }}
          >
            {section.label}
          </Link>
        ))}
        {isOwner && (
          <Link
            to='/settings'
            className={sectionBase}
            activeProps={{ className: cn(sectionBase, sectionActive) }}
          >
            Settings
          </Link>
        )}
      </nav>
      <Outlet />
    </div>
  )
}
