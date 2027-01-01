import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BadgeCheck,
  Bell,
  BookOpen,
  Car,
  GraduationCap,
  CalendarCheck,
  CheckCheck,
  CreditCard,
  Info,
  Megaphone,
  MessageSquare,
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
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHero } from '@/components/dashboard/page-hero'
import { relativeTime } from '@/features/needs/lib'

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  booking: CalendarCheck,
  payment: CreditCard,
  lesson: BookOpen,
  payout: Wallet,
  need: Megaphone,
  support: Users,
  system: Info,
  verification: BadgeCheck,
  message: MessageSquare,
  course: GraduationCap,
  travel: Car,
}

/** Only in-app paths the database triggers write; anything else is ignored. */
const KNOWN_LINKS = [
  '/bookings',
  '/payments',
  '/lessons',
  '/teachers',
  '/admin/payments',
  '/notifications',
  '/teacher-verification',
  '/admin/teachers',
  '/ads',
  '/my-lessons',
  '/messages',
  '/courses',
  '/earnings',
  '/in-person',
  '/admin/payouts',
  '/admin/rides',
] as const

function NotificationCard({ item }: { item: Notification }) {
  const { t } = useI18n()
  const markRead = useNotificationsStore((state) => state.markRead)
  const Icon = KIND_ICON[item.kind]
  const link =
    item.link && /^\/messages\/[0-9a-f-]{36}$/.test(item.link)
      ? item.link
      : KNOWN_LINKS.includes(item.link as (typeof KNOWN_LINKS)[number])
        ? (item.link as (typeof KNOWN_LINKS)[number])
        : null

  return (
    <Card
      className={cn(
        'gap-0 p-0',
        !item.read && 'border-primary/40 bg-primary/5'
      )}
    >
      <CardContent className='flex items-start gap-3 p-4 sm:p-5'>
        <span className='relative mt-0.5 shrink-0'>
          <Icon className='size-5 text-teal' aria-hidden='true' />
          {!item.read && (
            <span className='absolute -end-1 -top-1 size-2 rounded-full bg-primary' />
          )}
        </span>
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-baseline justify-between gap-2'>
            <p className={item.read ? 'font-medium' : 'font-semibold'}>
              {item.title}
            </p>
            <span className='shrink-0 text-xs text-muted-foreground'>
              {relativeTime(item.createdAt, t)}
            </span>
          </div>
          {item.body && (
            <p className='mt-0.5 text-sm leading-6 text-muted-foreground'>
              {item.body}
            </p>
          )}
          <div className='mt-2 flex flex-wrap gap-2'>
            {link && (
              <Button
                size='sm'
                className='min-h-11'
                asChild
                onClick={() => markRead(item.id)}
              >
                <Link to={link}>{t('phase2.open')}</Link>
              </Button>
            )}
            {!item.read && (
              <Button
                size='sm'
                variant='outline'
                className='min-h-11'
                onClick={() => markRead(item.id)}
              >
                {t('phase2.mark_read')}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function NotificationsPage() {
  const { t } = useI18n()
  const notifications = useNotificationsStore((state) => state.notifications)
  const unreadCount = useNotificationsStore((state) => state.unreadCount)
  const status = useNotificationsStore((state) => state.status)
  const error = useNotificationsStore((state) => state.error)
  const load = useNotificationsStore((state) => state.load)
  const markAllRead = useNotificationsStore((state) => state.markAllRead)

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHero art='learning'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          {t('nav.notifications')}
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          {t('phase2.notifications_title')}
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          {t('phase2.notifications_subtitle')}
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-4 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              {t('phase2.notifications_error')}
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button
              className='mt-2 min-h-11'
              size='sm'
              variant='outline'
              onClick={() => void load()}
            >
              {t('phase2.retry')}
            </Button>
          </div>
        )}

        {status === 'loading' || status === 'idle' ? (
          <div className='space-y-3'>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className='h-24 w-full rounded-2xl' />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className='rounded-2xl border bg-card p-8 text-center'>
            <Bell
              className='mx-auto size-8 text-muted-foreground'
              aria-hidden='true'
            />
            <p className='mt-3 font-medium'>
              {t('phase2.notifications_empty')}
            </p>
            <p className='mx-auto mt-1 max-w-md text-sm text-muted-foreground'>
              {t('phase2.notifications_empty_next')}
            </p>
            <div className='mt-4 flex flex-wrap items-center justify-center gap-2'>
              <Button asChild className='min-h-11'>
                <Link to='/teachers'>{t('nav.find_teachers')}</Link>
              </Button>
              <Button asChild variant='outline' className='min-h-11'>
                <Link to='/bookings'>{t('easy.go_bookings')}</Link>
              </Button>
              <Button asChild variant='ghost' className='min-h-11'>
                <a href='tel:+251995270894'>
                  {t('easy.need_help_call')} 0995270894
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {unreadCount > 0 && (
              <div className='flex justify-end'>
                <Button
                  variant='outline'
                  className='min-h-11'
                  onClick={markAllRead}
                >
                  <CheckCheck className='me-1 size-4' aria-hidden='true' />
                  {t('phase2.mark_all_read')}
                </Button>
              </div>
            )}
            <div className='space-y-3'>
              {notifications.map((item) => (
                <NotificationCard key={item.id} item={item} />
              ))}
            </div>
          </>
        )}
      </main>
    </>
  )
}
