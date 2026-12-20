import { useState } from 'react'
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
import { toast } from 'sonner'
import {
  useNotificationsStore,
  type Notification,
  type NotificationKind,
} from '@/stores/notifications-store'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHero } from '@/components/dashboard/page-hero'

const KIND_LABEL: Record<NotificationKind, string> = {
  booking: 'Booking',
  payment: 'Payment',
  lesson: 'Lesson',
  payout: 'Payout',
  need: 'Request',
  support: 'Support',
  system: 'System',
}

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

function NotificationCard({
  item,
  onMarkRead,
}: {
  item: Notification
  onMarkRead: (id: string) => void
}) {
  const Icon = KIND_ICON[item.kind]

  return (
    <article
      className={cn(
        'flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-start',
        item.read ? '' : 'border-teal/20 bg-teal/5'
      )}
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full',
          item.read
            ? 'bg-muted text-muted-foreground'
            : 'bg-primary/10 text-primary'
        )}
      >
        <Icon className='size-5' aria-hidden='true' />
      </span>

      <div className='min-w-0 flex-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <h2 className='font-semibold'>{item.title}</h2>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              item.read
                ? 'bg-muted text-muted-foreground'
                : 'bg-tint-mint text-success'
            )}
          >
            {item.read ? 'Read' : 'Unread'}
          </span>
          <span className='rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'>
            {KIND_LABEL[item.kind]}
          </span>
        </div>
        <p className='mt-1 text-sm leading-6 text-muted-foreground'>
          {item.body}
        </p>
        <p className='mt-1 text-xs text-muted-foreground'>
          {relativeTime(item.createdAt)}
        </p>
      </div>

      {!item.read && (
        <Button
          size='sm'
          variant='outline'
          className='w-full sm:w-auto'
          onClick={() => onMarkRead(item.id)}
        >
          Mark read
        </Button>
      )}
    </article>
  )
}

export function NotificationsPage() {
  const notifications = useNotificationsStore((state) => state.notifications)
  const unreadCount = useNotificationsStore((state) => state.unreadCount)
  const markRead = useNotificationsStore((state) => state.markRead)
  const markAllRead = useNotificationsStore((state) => state.markAllRead)

  const [tab, setTab] = useState<'all' | 'unread'>('all')

  const unread = notifications.filter((item) => !item.read)

  function handleMarkRead(id: string) {
    markRead(id)
    toast.success('Notification marked as read (preview)')
  }

  function handleMarkAllRead() {
    markAllRead()
    toast.success('All notifications marked as read (preview)')
  }

  return (
    <>
      <PageHero art='learning'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              Notifications
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              Your updates in one place
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Bookings, payments, lessons, payouts and system updates — all in
              one feed.
            </p>
          </div>
          <Button
            variant='outline'
            size='sm'
            disabled={unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            Mark all read
          </Button>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as 'all' | 'unread')}
        >
          <TabsList className='flex h-auto w-full flex-wrap justify-start gap-1'>
            <TabsTrigger value='all' className='gap-1'>
              All
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {notifications.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value='unread' className='gap-1'>
              Unread
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {unread.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value='all' className='mt-4'>
            {notifications.length === 0 ? (
              <div className='rounded-2xl border bg-card p-10 text-center'>
                <Bell className='mx-auto size-8 text-muted-foreground' />
                <p className='mt-3 font-medium'>No notifications yet</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  Updates about your lessons and payments will show up here.
                </p>
              </div>
            ) : (
              <div className='space-y-4'>
                {notifications.map((item) => (
                  <NotificationCard
                    key={item.id}
                    item={item}
                    onMarkRead={handleMarkRead}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value='unread' className='mt-4'>
            {unread.length === 0 ? (
              <div className='rounded-2xl border bg-card p-10 text-center'>
                <Bell className='mx-auto size-8 text-muted-foreground' />
                <p className='mt-3 font-medium'>You're all caught up</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  There are no unread notifications right now.
                </p>
              </div>
            ) : (
              <div className='space-y-4'>
                {unread.map((item) => (
                  <NotificationCard
                    key={item.id}
                    item={item}
                    onMarkRead={handleMarkRead}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
