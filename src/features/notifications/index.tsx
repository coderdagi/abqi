import { useEffect, useState } from 'react'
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
import { toast } from 'sonner'
import {
  useNotificationsStore,
  type Notification,
  type NotificationKind,
} from '@/stores/notifications-store'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHero } from '@/components/dashboard/page-hero'
import { relativeTime } from '@/features/needs/lib'

const KIND_KEY: Record<NotificationKind, string> = {
  booking: 'notify.kind.booking',
  payment: 'notify.kind.payment',
  lesson: 'notify.kind.lesson',
  payout: 'notify.kind.payout',
  need: 'notify.kind.need',
  support: 'notify.kind.support',
  system: 'notify.kind.system',
  safety: 'phase4.kind_safety',
}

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

function NotificationCard({
  item,
  onMarkRead,
}: {
  item: Notification
  onMarkRead: (id: string) => void
}) {
  const { t } = useI18n()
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
            {item.read ? t('notify.read') : t('notify.unread')}
          </span>
          <span className='rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'>
            {t(KIND_KEY[item.kind])}
          </span>
        </div>
        <p className='mt-1 text-sm leading-6 text-muted-foreground'>
          {item.body}
        </p>
        <p className='mt-1 text-xs text-muted-foreground'>
          {relativeTime(item.createdAt, t)}
        </p>
      </div>

      {!item.read && (
        <Button
          size='sm'
          variant='outline'
          className='min-h-11 w-full sm:w-auto'
          onClick={() => onMarkRead(item.id)}
        >
          {t('notify.mark_read')}
        </Button>
      )}
    </article>
  )
}

export function NotificationsPage() {
  const { t } = useI18n()
  const notifications = useNotificationsStore((state) => state.notifications)
  const unreadCount = useNotificationsStore((state) => state.unreadCount)
  const markRead = useNotificationsStore((state) => state.markRead)
  const markAllRead = useNotificationsStore((state) => state.markAllRead)
  const status = useNotificationsStore((state) => state.status)
  const load = useNotificationsStore((state) => state.load)
  useEffect(() => {
    void load()
  }, [load])

  const [tab, setTab] = useState<'all' | 'unread'>('all')

  const unread = notifications.filter((item) => !item.read)

  function handleMarkRead(id: string) {
    markRead(id)
    toast.success(t('notify.marked_toast'))
  }

  function handleMarkAllRead() {
    markAllRead()
    toast.success(t('notify.marked_all_toast'))
  }

  return (
    <>
      <PageHero art='learning'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              {t('notify.eyebrow')}
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              {t('notify.title')}
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              {t('notify.sub')}
            </p>
          </div>
          <Button
            variant='outline'
            size='sm'
            disabled={unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            {t('notify.mark_all')}
          </Button>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {(status === 'unavailable' || status === 'error') && (
          <div
            role='status'
            aria-live='polite'
            className='rounded-2xl border bg-card p-6 text-center'
          >
            <Bell className='mx-auto size-8 text-muted-foreground' />
            <p className='mt-3 text-sm text-muted-foreground'>
              {status === 'unavailable'
                ? t('phase4.notifications_unavailable')
                : t('phase4.notifications_error')}
            </p>
            {status === 'error' && (
              <Button
                className='mt-4 min-h-11'
                variant='outline'
                onClick={() => void load()}
              >
                {t('phase3.retry')}
              </Button>
            )}
          </div>
        )}
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as 'all' | 'unread')}
        >
          <TabsList className='flex h-auto w-full flex-wrap justify-start gap-1'>
            <TabsTrigger value='all' className='gap-1'>
              {t('common.all')}
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {notifications.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value='unread' className='gap-1'>
              {t('notify.unread')}
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {unread.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value='all' className='mt-4'>
            {notifications.length === 0 ? (
              <div className='rounded-2xl border bg-card p-10 text-center'>
                <Bell className='mx-auto size-8 text-muted-foreground' />
                <p className='mt-3 font-medium'>{t('notify.empty')}</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  {t('notify.empty_sub')}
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
                <p className='mt-3 font-medium'>{t('notify.caught_up')}</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  {t('notify.caught_up_sub')}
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

        {status === 'demo' && (
          <p className='pb-2 text-center text-xs text-muted-foreground'>
            {t('phase4.demo_notifications')}
          </p>
        )}
      </main>
    </>
  )
}
