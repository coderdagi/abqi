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
        data-mobile-bar
        className='fixed inset-x-0 bottom-0 z-50 pb-[calc(0.75rem+env(safe-area-inset-bottom))] transition-[transform,opacity] duration-200 ease-out sm:hidden'
      >
        <ul className='mx-3 grid grid-cols-5 gap-1 rounded-[1.5rem] border border-border/70 bg-card/90 p-1.5 shadow-float backdrop-blur-xl'>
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
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-11 flex-col items-center justify-center gap-1 rounded-[1.1rem] py-2 text-[10px] font-medium transition-[background-color,color,transform] active:scale-[0.94]',
                    active
                      ? 'bg-primary text-primary-foreground shadow-pill'
                      : 'text-muted-foreground'
                  )}
                >
                  <span className='relative'>
                    <Icon className='size-5' />
                    {item.url === '/notifications' && unread > 0 && (
                      <span className='absolute -end-2 -top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-white shadow-sm'>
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
              className='flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-[1.1rem] py-2 text-[10px] font-medium text-muted-foreground transition-[background-color,transform] hover:bg-muted active:scale-[0.94]'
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
