import { Link } from '@tanstack/react-router'
import {
  Bell,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Info,
  Megaphone,
  Users,
  Wallet,
} from 'lucide-react'
import {
  useNotificationsStore,
  type Notification,
  type NotificationKind,
} from '@/stores/notifications-store'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  booking: CalendarCheck,
  payment: CreditCard,
  lesson: BookOpen,
  payout: Wallet,
  need: Megaphone,
  support: Users,
  system: Info,
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString()
}

function NotificationRow({ item }: { item: Notification }) {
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
            {relativeTime(item.createdAt)}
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
          <p className='text-sm font-semibold'>Notifications</p>
          <Button
            variant='ghost'
            size='sm'
            className='h-7 text-xs'
            disabled={unreadCount === 0}
            onClick={markAllRead}
          >
            Mark all read
          </Button>
        </div>

        <div className='max-h-80 overflow-y-auto'>
          {notifications.length === 0 ? (
            <p className='px-2 py-8 text-center text-sm text-muted-foreground'>
              You're all caught up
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
