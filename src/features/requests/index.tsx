import { useEffect, useMemo, useState } from 'react'
import { Clock3, Inbox, MapPin, Video } from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchMyBookings,
  updateBookingStatus,
  type Booking,
} from '@/lib/bookings'
import { exactAddressLabel } from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import { formatBookingTotal } from '@/lib/pricing'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHero } from '@/components/dashboard/page-hero'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { MessageBookingButton } from '@/components/message-booking-button'

type RequestStatus = 'pending' | 'accepted' | 'declined'

function toRequestStatus(status: Booking['status']): RequestStatus | null {
  if (status === 'requested') return 'pending'
  if (status === 'declined' || status === 'cancelled') return 'declined'
  // accepted, awaiting_verification, confirmed, completed, refunded all mean
  // the teacher already said yes.
  return 'accepted'
}

function when(booking: Booking) {
  const d = new Date(`${booking.date}T00:00:00`)
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function timeLeft(
  booking: Booking,
  t: (key: string, vars?: Record<string, string | number>) => string
) {
  const created = new Date(booking.createdAt).getTime()
  const hrs = Math.max(0, 24 - Math.round((Date.now() - created) / 3_600_000))
  return hrs > 0
    ? t('requests.hours_left', { count: hrs })
    : t('requests.due_now')
}

function RequestCard({
  booking,
  onAccept,
  onDecline,
}: {
  booking: Booking
  onAccept: () => void
  onDecline: () => void
}) {
  const { t } = useI18n()
  const status = toRequestStatus(booking.status)
  const pending = status === 'pending'
  return (
    <Card>
      <CardContent className='space-y-3 p-5'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div>
            <p className='font-semibold'>{booking.childName}</p>
            <p className='text-sm text-muted-foreground'>{booking.subject}</p>
          </div>
          <Badge
            variant='outline'
            className={cn(
              'font-medium',
              status === 'pending' && 'bg-tint-butter text-warning',
              status === 'accepted' && 'bg-tint-mint text-success',
              status === 'declined' && 'bg-muted text-muted-foreground'
            )}
          >
            {status === 'pending'
              ? timeLeft(booking, t)
              : status === 'accepted'
                ? t('requests.accepted_tab')
                : t('requests.declined_tab')}
          </Badge>
        </div>

        <div className='flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground'>
          <span className='flex items-center gap-1'>
            <Clock3 className='size-4' /> {when(booking)} · {booking.time}
          </span>
          <span className='flex items-center gap-1'>
            <MapPin className='size-4' /> {booking.area || t('requests.online')}
          </span>
          {booking.customAddress && (
            <span className='flex items-center gap-1'>
              <MapPin className='size-4' /> {t('address.exact')}:{' '}
              {exactAddressLabel(booking.customAddress)}
            </span>
          )}
          <span className='flex items-center gap-1'>
            <Video className='size-4' /> {booking.format}
          </span>
          <span className='font-medium text-foreground'>
            {formatBookingTotal(
              booking.priceEtb,
              booking.unitPriceEtb,
              booking.priceType,
              booking.priceQuantity
            )}
          </span>
        </div>

        {booking.note && (
          <p className='rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground'>
            {booking.note}
          </p>
        )}

        <div className='flex flex-wrap gap-2'>
          {pending ? (
            <>
              <Button onClick={onAccept}>{t('requests.accept')}</Button>
              <Button variant='outline' onClick={onDecline}>
                {t('requests.decline')}
              </Button>
              <MessageBookingButton
                bookingId={booking.id}
                bookingStatus={booking.status}
                label={t('requests.message_learner')}
              />
            </>
          ) : status === 'accepted' ? (
            <MessageBookingButton
              bookingId={booking.id}
              bookingStatus={booking.status}
              label={t('requests.message_learner')}
            />
          ) : (
            <span className='text-sm text-muted-foreground'>
              {t('requests.you_declined')}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export function RequestsPage() {
  const { t } = useI18n()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState('pending')

  function load() {
    setStatus('loading')
    fetchMyBookings().then((result) => {
      setBookings(result.bookings)
      setLoadError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  useEffect(() => {
    let cancelled = false
    fetchMyBookings().then((result) => {
      if (cancelled) return
      setBookings(result.bookings)
      setLoadError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  // RLS already scopes `fetchMyBookings()` to this teacher's assignments
  // (or a parent's own bookings, or admin's full view) — a teacher account
  // only ever sees bookings where `teacher_id = auth.uid()`.
  const requests = useMemo(
    () => bookings.filter((b) => toRequestStatus(b.status) !== null),
    [bookings]
  )

  const counts = useMemo(
    () => ({
      pending: requests.filter((r) => toRequestStatus(r.status) === 'pending')
        .length,
      accepted: requests.filter((r) => toRequestStatus(r.status) === 'accepted')
        .length,
      declined: requests.filter((r) => toRequestStatus(r.status) === 'declined')
        .length,
      all: requests.length,
    }),
    [requests]
  )

  const list = (key: 'pending' | 'accepted' | 'declined' | 'all') =>
    key === 'all'
      ? requests
      : requests.filter((r) => toRequestStatus(r.status) === key)

  async function handleAccept(b: Booking) {
    const { error } = await updateBookingStatus(b.id, 'accepted')
    if (error) {
      toast.error(error)
      return
    }
    toast.success(t('requests.accepted_toast', { name: b.childName }))
    load()
  }

  async function handleDecline(b: Booking) {
    const { error } = await updateBookingStatus(b.id, 'declined')
    if (error) {
      toast.error(error)
      return
    }
    toast.success(t('requests.declined_toast', { name: b.childName }))
    load()
  }

  return (
    <>
      <PageHero art='teaching'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          {t('requests.teaching')}
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          {t('requests.title')}
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          {t('requests.sub')}
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <EmptyState
            tone='error'
            title={t('requests.load_error')}
            description={loadError ?? undefined}
            action={{ label: t('state.try_again'), onClick: load }}
            secondaryAction={{
              label: t('state.go_dashboard'),
              to: '/dashboard',
            }}
          />
        )}

        {status === 'loading' ? (
          <LoadingState rows={3} />
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value='pending'>
                {t('requests.pending')} ({counts.pending})
              </TabsTrigger>
              <TabsTrigger value='accepted'>
                {t('requests.accepted_tab')} ({counts.accepted})
              </TabsTrigger>
              <TabsTrigger value='declined'>
                {t('requests.declined_tab')} ({counts.declined})
              </TabsTrigger>
              <TabsTrigger value='all'>
                {t('common.all')} ({counts.all})
              </TabsTrigger>
            </TabsList>

            {(['pending', 'accepted', 'declined', 'all'] as const).map(
              (key) => (
                <TabsContent key={key} value={key} className='space-y-4'>
                  {list(key).length === 0 ? (
                    <EmptyState
                      icon={Inbox}
                      title={t(
                        key === 'pending'
                          ? 'requests.empty_pending'
                          : key === 'accepted'
                            ? 'requests.empty_accepted'
                            : key === 'declined'
                              ? 'requests.empty_declined'
                              : 'requests.empty_all'
                      )}
                      description={t('requests.empty_next')}
                      action={{
                        label: t('requests.update_profile'),
                        to: '/settings',
                      }}
                      secondaryAction={{
                        label: t('state.go_dashboard'),
                        to: '/dashboard',
                      }}
                    />
                  ) : (
                    list(key).map((b) => (
                      <RequestCard
                        key={b.id}
                        booking={b}
                        onAccept={() => handleAccept(b)}
                        onDecline={() => handleDecline(b)}
                      />
                    ))
                  )}
                </TabsContent>
              )
            )}
          </Tabs>
        )}
      </main>
    </>
  )
}
