import { useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import {
  Baby,
  Bell,
  CalendarClock,
  CalendarDays,
  CreditCard,
  FileText,
  Flag,
  Inbox,
  LayoutDashboard,
  MoreHorizontal,
  Search,
  UsersRound,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useNotificationsStore } from '@/stores/notifications-store'
import { cn } from '@/lib/utils'
import { MobileMoreSheet } from '@/components/mobile-more-sheet'

const ITEMS: Record<
  string,
  { label: string; url: string; icon: typeof LayoutDashboard }[]
> = {
  learner: [
    { label: 'Home', url: '/dashboard', icon: LayoutDashboard },
    { label: 'Teachers', url: '/teachers', icon: Search },
    { label: 'Bookings', url: '/bookings', icon: CalendarDays },
    { label: 'Alerts', url: '/notifications', icon: Bell },
  ],
  teacher: [
    { label: 'Home', url: '/dashboard', icon: LayoutDashboard },
    { label: 'Requests', url: '/requests', icon: Inbox },
    { label: 'Schedule', url: '/schedule', icon: CalendarClock },
    { label: 'Alerts', url: '/notifications', icon: Bell },
  ],
  parent: [
    { label: 'Home', url: '/dashboard', icon: LayoutDashboard },
    { label: 'Children', url: '/children', icon: Baby },
    { label: 'Payments', url: '/payments', icon: CreditCard },
    { label: 'Alerts', url: '/notifications', icon: Bell },
  ],
  admin: [
    { label: 'Overview', url: '/admin', icon: LayoutDashboard },
    { label: 'Bookings', url: '/admin/bookings', icon: CalendarDays },
    { label: 'Users', url: '/users', icon: UsersRound },
    { label: 'Alerts', url: '/notifications', icon: Bell },
  ],
  owner: [
    { label: 'Overview', url: '/admin', icon: Flag },
    { label: 'Users', url: '/users', icon: UsersRound },
    { label: 'Documents', url: '/documents', icon: FileText },
    { label: 'Alerts', url: '/notifications', icon: Bell },
  ],
}

export function MobileBottomBar() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const role = useAuthStore((s) => {
    const raw = s.auth.user?.role[0]
    return raw === 'user' ? 'learner' : raw
  })
  const unread = useNotificationsStore((s) => s.unreadCount)

  if (!role) return null
  const items = ITEMS[role] ?? ITEMS.learner

  return (
    <>
      <nav
        aria-label='Primary'
        className='fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden'
      >
        <ul className='grid grid-cols-5'>
          {items.map((item) => {
            const active =
              item.url === '/dashboard'
                ? location.pathname === '/dashboard'
                : location.pathname.startsWith(item.url)
            const Icon = item.icon
            return (
              <li key={item.url}>
                <Link
                  to={item.url}
                  className={cn(
                    'relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium',
                    active ? 'text-primary' : 'text-muted-foreground'
                  )}
                >
                  {active && (
                    <span className='absolute inset-x-4 top-0 h-0.5 rounded-full bg-primary' />
                  )}
                  <span className='relative'>
                    <Icon className='size-5' />
                    {item.url === '/notifications' && unread > 0 && (
                      <span className='text-destructive-foreground absolute -end-1.5 -top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold'>
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </span>
                  {item.label}
                </Link>
              </li>
            )
          })}
          <li>
            <button
              type='button'
              onClick={() => setOpen(true)}
              className='flex w-full flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-muted-foreground'
            >
              <MoreHorizontal className='size-5' />
              More
            </button>
          </li>
        </ul>
      </nav>
      <MobileMoreSheet open={open} onOpenChange={setOpen} />
    </>
  )
}
