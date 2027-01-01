import { useEffect, useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import {
  Baby,
  Bell,
  CalendarDays,
  CreditCard,
  Flag,
  Inbox,
  LayoutDashboard,
  MoreHorizontal,
  Search,
  UsersRound,
  Video,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useMessagesStore } from '@/stores/messages-store'
import { useNotificationsStore } from '@/stores/notifications-store'
import { useI18n } from '@/lib/i18n'
import { navKeyFor } from '@/lib/nav-keys'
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
    { label: 'Lessons', url: '/lessons', icon: Video },
  ],
  teacher: [
    { label: 'Home', url: '/dashboard', icon: LayoutDashboard },
    { label: 'Requests', url: '/requests', icon: Inbox },
    { label: 'Bookings', url: '/bookings', icon: CalendarDays },
    { label: 'Lessons', url: '/lessons', icon: Video },
  ],
  parent: [
    { label: 'Home', url: '/dashboard', icon: LayoutDashboard },
    { label: 'Children', url: '/children', icon: Baby },
    { label: 'Teachers', url: '/teachers', icon: Search },
    { label: 'Payments', url: '/payments', icon: CreditCard },
  ],
  admin: [
    { label: 'Overview', url: '/admin', icon: LayoutDashboard },
    { label: 'Teachers', url: '/admin/teachers', icon: Search },
    { label: 'Bookings', url: '/admin/bookings', icon: CalendarDays },
    { label: 'Payments', url: '/admin/payments', icon: CreditCard },
  ],
  owner: [
    { label: 'Overview', url: '/admin', icon: Flag },
    { label: 'Users', url: '/users', icon: UsersRound },
    { label: 'Payments', url: '/admin/payments', icon: CreditCard },
    { label: 'Alerts', url: '/notifications', icon: Bell },
  ],
}

export function MobileBottomBar() {
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  const location = useLocation()
  const role = useAuthStore((s) => {
    const raw = s.auth.user?.role[0]
    return raw === 'user' ? 'learner' : raw
  })
  const unread = useNotificationsStore((s) => s.unreadCount)
  const unreadMessages = useMessagesStore((s) => s.unreadCount)
  const watchMessages = useMessagesStore((s) => s.watch)
  useEffect(() => {
    watchMessages()
  }, [watchMessages])

  // Welcome is a full-screen flow with its own actions — the bottom bar
  // would cover its main button on phones.
  if (!role || location.pathname.startsWith('/welcome')) return null
  const items = ITEMS[role] ?? ITEMS.learner

  return (
    <>
      <nav
        aria-label={t('nav.primary')}
        data-mobile-bar
        className='fixed inset-x-0 bottom-0 z-50 pb-[calc(0.75rem+env(safe-area-inset-bottom))] transition-[transform,opacity] duration-200 ease-out sm:hidden'
      >
        <ul
          style={{
            gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))`,
          }}
          className='mx-3 grid gap-1 rounded-[1.5rem] border border-border/70 bg-card/90 p-1.5 shadow-float backdrop-blur-xl'
        >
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
                    'relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-[1.1rem] py-2 text-[11px] font-medium transition-[background-color,color,transform] outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.94]',
                    active
                      ? 'bg-primary text-primary-foreground shadow-pill'
                      : 'text-muted-foreground'
                  )}
                >
                  <span className='relative'>
                    <Icon className='size-5' />
                    {item.url === '/notifications' && unread > 0 && (
                      <span
                        aria-hidden
                        className='absolute -end-2 -top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground shadow-sm'
                      >
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </span>
                  {navKeyFor(item.label)
                    ? t(navKeyFor(item.label))
                    : item.label}
                </Link>
              </li>
            )
          })}
          <li>
            <button
              type='button'
              aria-label={t('nav.more')}
              onClick={() => setOpen(true)}
              className='relative flex min-h-12 w-full flex-col items-center justify-center gap-1 rounded-[1.1rem] py-2 text-[11px] font-medium text-muted-foreground transition-[background-color,transform] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.94]'
            >
              <span className='relative'>
                <MoreHorizontal className='size-5' />
                {unreadMessages > 0 && (
                  <span
                    aria-hidden
                    className='absolute -end-2 -top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground shadow-sm'
                  >
                    {unreadMessages > 9 ? '9+' : unreadMessages}
                  </span>
                )}
              </span>
              {t('nav.more')}
            </button>
          </li>
        </ul>
      </nav>
      <MobileMoreSheet open={open} onOpenChange={setOpen} />
    </>
  )
}
