import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Bell,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Info,
  Megaphone,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react'
import {
  useNotificationsStore,
  type Notification,
  type NotificationKind,
} from '@/stores/notifications-store'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { relativeTime } from '@/features/needs/lib'

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  booking: CalendarCheck,
  payment: CreditCard,
  lesson: BookOpen,
  payout: Wallet,
  need: Megaphone,
  support: Users,
  system: Info,
  safety: ShieldAlert,
}

function NotificationRow({ item }: { item: Notification }) {
  const { t } = useI18n()
  const markRead = useNotificationsStore((state) => state.markRead)
  const Icon = KIND_ICON[item.kind]

  return (
    <button
      type='button'
      className={cn(
        'flex w-full items-start gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-accent',
        item.read ? '' : 'bg-accent/50'
      )}
      onClick={() => markRead(item.id)}
    >
      <span className='relative mt-0.5 shrink-0'>
        <Icon className='size-4 text-teal' aria-hidden='true' />
        {!item.read && (
          <span className='absolute -end-1 -top-1 size-2 rounded-full bg-primary' />
        )}
      </span>
      <span className='min-w-0 flex-1'>
        <span className='flex items-baseline justify-between gap-2'>
          <span
            className={cn(
              'truncate text-sm',
              item.read ? 'font-medium' : 'font-semibold'
            )}
          >
            {item.title}
          </span>
          <span className='shrink-0 text-xs text-muted-foreground'>
            {relativeTime(item.createdAt, t)}
          </span>
        </span>
        <span className='mt-0.5 block text-xs leading-5 text-muted-foreground'>
          {item.body}
        </span>
      </span>
    </button>
  )
}

export function NotificationBell() {
  const { t } = useI18n()
  const load = useNotificationsStore((state) => state.load)
  const status = useNotificationsStore((state) => state.status)
  useEffect(() => {
    void load()
  }, [load])
  const notifications = useNotificationsStore((state) => state.notifications)
  const unreadCount = useNotificationsStore((state) => state.unreadCount)
  const markAllRead = useNotificationsStore((state) => state.markAllRead)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          aria-label={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
              : 'Notifications'
          }
          className='relative rounded-full border border-border/70 bg-card/60 text-muted-foreground shadow-soft'
        >
          <Bell className='size-4' />
          {unreadCount > 0 && (
            <span className='text-destructive-foreground absolute end-0.5 top-0.5 min-w-4 rounded-full bg-destructive px-1 text-[10px] leading-4 font-medium'>
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align='end'
        sideOffset={8}
        className='w-80 rounded-[1.25rem] p-2'
      >
        <div className='flex items-center justify-between px-2 py-1.5'>
          <p className='text-sm font-semibold'>{t('notify.title')}</p>
          <Button
            variant='ghost'
            size='sm'
            className='h-7 text-xs'
            disabled={unreadCount === 0}
            onClick={markAllRead}
          >
            {t('notify.mark_all')}
          </Button>
        </div>

        <div className='max-h-80 overflow-y-auto'>
          {status === 'unavailable' ? (
            <p className='px-2 py-8 text-center text-sm text-muted-foreground'>
              {t('phase4.notifications_unavailable')}
            </p>
          ) : notifications.length === 0 ? (
            <p className='px-2 py-8 text-center text-sm text-muted-foreground'>
              {t('notify.caught_up')}
            </p>
          ) : (
            <div className='space-y-1'>
              {notifications.map((item) => (
                <NotificationRow key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>

        <div className='mt-1 border-t pt-1'>
          <Link
            to='/notifications'
            className='block rounded-lg px-2 py-1.5 text-center text-sm font-medium text-primary hover:bg-accent'
          >
            View all
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
