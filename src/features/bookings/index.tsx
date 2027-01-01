import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Clock3,
  Copy,
  MapPin,
  Star,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchMyBookings,
  submitPaymentReference,
  updateBookingStatus,
  type Booking as RealBooking,
  type BookingStatus as RealBookingStatus,
} from '@/lib/bookings'
import { exactAddressLabel } from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import { paymentMethods, paymentsConfigured } from '@/lib/payment-config'
import { formatBookingTotal } from '@/lib/pricing'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHero } from '@/components/dashboard/page-hero'
import { MessageBookingButton } from '@/components/message-booking-button'

type Status = RealBookingStatus

type Booking = {
  id: string
  subject: string
  teacher: string
  date: string
  time: string
  format: 'Online' | 'In person'
  area?: string
  exactAddress?: string
  priceEtb: number
  priceLabel: string
  status: Status
  note?: string
  rejectReason?: string
  classLink?: string
}

function fromReal(booking: RealBooking): Booking {
  return {
    id: booking.id,
    subject: booking.subject,
    teacher: booking.teacherName,
    date: new Date(`${booking.date}T00:00:00`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    }),
    time: booking.time,
    format: booking.format,
    area: booking.area || undefined,
    exactAddress: booking.customAddress
      ? exactAddressLabel(booking.customAddress)
      : undefined,
    priceEtb: booking.priceEtb,
    priceLabel: formatBookingTotal(
      booking.priceEtb,
      booking.unitPriceEtb,
      booking.priceType,
      booking.priceQuantity
    ),
    status: booking.status,
    note: booking.note || undefined,
    rejectReason: booking.rejectReason || undefined,
    classLink: booking.classLink || undefined,
  }
}

type TabDef = {
  id: string
  label: string
  statuses: readonly Status[]
}

const TABS: TabDef[] = [
  { id: 'waiting', label: 'Waiting', statuses: ['requested'] },
  { id: 'to_pay', label: 'To pay', statuses: ['accepted'] },
  { id: 'checking', label: 'Checking', statuses: ['awaiting_verification'] },
  { id: 'confirmed', label: 'Confirmed', statuses: ['confirmed'] },
  { id: 'past', label: 'Past', statuses: ['completed', 'refunded'] },
  {
    id: 'cancelled',
    label: 'Cancelled',
    statuses: ['cancelled', 'declined'],
  },
]

const STATUS_BADGE: Record<Status, { label: string; className: string }> = {
  requested: {
    label: 'Waiting for answer',
    className: 'bg-muted text-muted-foreground',
  },
  accepted: { label: 'To pay', className: 'bg-tint-butter text-warning' },
  awaiting_verification: {
    label: 'Admin checking payment',
    className: 'bg-tint-butter text-warning',
  },
  confirmed: { label: 'Confirmed', className: 'bg-tint-mint text-success' },
  completed: {
    label: 'Completed',
    className: 'bg-muted text-muted-foreground',
  },
  declined: {
    label: 'Declined',
    className: 'bg-destructive/10 text-destructive',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-muted text-muted-foreground',
  },
  refunded: { label: 'Refunded', className: 'bg-tint-mint text-success' },
}

const TIMELINE: Status[] = [
  'requested',
  'accepted',
  'awaiting_verification',
  'confirmed',
]

function Timeline({ status }: { status: Status }) {
  const currentIndex = TIMELINE.indexOf(status)
  if (currentIndex === -1) return null
  const labels = ['Requested', 'Accepted', 'Checking', 'Confirmed']
  return (
    <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs'>
      {labels.map((label, index) => (
        <span key={label} className='flex items-center gap-1.5'>
          <span
            className={cn(
              'size-2 rounded-full',
              index <= currentIndex ? 'bg-primary' : 'bg-muted-foreground/30'
            )}
          />
          <span
            className={
              index === currentIndex
                ? 'font-medium text-foreground'
                : 'text-muted-foreground'
            }
          >
            {label}
          </span>
          {index < labels.length - 1 && (
            <span className='ms-1 h-px w-4 bg-border' />
          )}
        </span>
      ))}
    </div>
  )
}

function BookingCard({
  booking,
  onChanged,
}: {
  booking: Booking
  onChanged: () => void
}) {
  const { t } = useI18n()
  const badge = STATUS_BADGE[booking.status]
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null)
  const [disputeOpen, setDisputeOpen] = useState(false)
  const [reference, setReference] = useState('')
  const [method, setMethod] = useState<'telebirr' | 'cbe'>(
    paymentMethods[0]?.id ?? 'telebirr'
  )

  async function copyAccount(account: string) {
    try {
      await navigator.clipboard.writeText(account)
      setCopiedAccount(account)
      toast.success(t('phase2.account_copied'))
    } catch {
      toast.error(t('phase2.copy_failed'))
    }
  }

  async function markPaid() {
    const trimmed = reference.trim()
    if (!paymentsConfigured) {
      toast.error(
        'Payments are not configured yet — contact the Abqi team before paying.'
      )
      return
    }
    if (trimmed.length < 4) {
      toast.error(
        'Enter the transaction reference from your payment confirmation first.'
      )
      return
    }
    // Submitting a reference only makes the payment PENDING.
    // Booking is confirmed only after admin/owner manually approves.
    const { error } = await submitPaymentReference(booking.id, trimmed, method)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(t('phase2.admin_checking_title'))
    onChanged()
  }

  async function cancelRequest() {
    const { error } = await updateBookingStatus(booking.id, 'cancelled')
    if (error) {
      toast.error(error)
    } else {
      toast.success('Request cancelled')
      onChanged()
    }
    setDisputeOpen(false)
  }

  return (
    <Card className='gap-0 p-0'>
      <CardContent className='space-y-3 p-4 sm:p-5'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div>
            <p className='font-semibold'>
              {booking.subject} with {booking.teacher}
            </p>
            <p className='text-sm text-muted-foreground'>{booking.id}</p>
          </div>
          <Badge className={cn('rounded-full', badge.className)}>
            {badge.label}
          </Badge>
        </div>

        <div className='flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground'>
          <span className='flex items-center gap-1'>
            <CalendarDays className='size-4' /> {booking.date} · {booking.time}
          </span>
          <span className='flex items-center gap-1'>
            {booking.format === 'Online' ? (
              <Video className='size-4' />
            ) : (
              <MapPin className='size-4' />
            )}
            {booking.format}
            {booking.area ? ` · ${booking.area}` : ''}
          </span>
          {booking.exactAddress && (
            <span className='flex items-center gap-1'>
              <MapPin className='size-4' />
              {t('address.exact')}: {booking.exactAddress}
            </span>
          )}
          <span className='font-medium text-foreground'>
            {booking.priceLabel}
          </span>
        </div>

        <Timeline status={booking.status} />

        {booking.status === 'accepted' && (
          <div className='space-y-2 rounded-xl border bg-tint-butter/40 p-3 text-sm'>
            <p className='flex items-center gap-1.5 font-medium'>
              <Clock3 className='size-4 text-warning' /> Teacher accepted — now
              pay
            </p>
            <ol className='list-decimal space-y-0.5 ps-5 text-muted-foreground'>
              <li>Pay the amount below to the account shown.</li>
              <li>
                Paste the payment reference (the code in your confirmation).
              </li>
              <li>
                Admin checks it by hand. Your booking is confirmed only after
                admin approves.
              </li>
            </ol>
            {booking.rejectReason && (
              <p className='text-destructive'>
                Previous payment was rejected by admin: {booking.rejectReason}
              </p>
            )}
            {paymentsConfigured ? (
              <>
                <div className='space-y-3'>
                  <div>
                    <p className='text-xs text-muted-foreground'>
                      {t('phase2.amount_to_pay')}
                    </p>
                    <p className='text-3xl font-semibold text-foreground'>
                      ETB {booking.priceEtb.toLocaleString()}
                    </p>
                  </div>
                  {paymentMethods.map((method) => (
                    <div
                      key={method.id}
                      className='flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3'
                    >
                      <div className='min-w-0'>
                        <p className='text-xs text-muted-foreground'>
                          {method.label}
                          {method.accountName ? ` · ${method.accountName}` : ''}
                        </p>
                        <p className='truncate text-lg font-semibold tracking-wide'>
                          {method.account}
                        </p>
                      </div>
                      <Button
                        type='button'
                        variant='outline'
                        className='min-h-11 shrink-0'
                        onClick={() => void copyAccount(method.account)}
                      >
                        {copiedAccount === method.account ? (
                          <Check className='me-1 size-4' aria-hidden='true' />
                        ) : (
                          <Copy className='me-1 size-4' aria-hidden='true' />
                        )}
                        {copiedAccount === method.account
                          ? t('phase2.account_copied')
                          : t('phase2.copy_account')}
                      </Button>
                    </div>
                  ))}
                  <p className='text-muted-foreground'>
                    Before you confirm, check the account name shown by your
                    payment app matches exactly. If it does not match, stop and
                    contact the Abqi team — do not pay.
                  </p>
                </div>
                <div className='space-y-1.5 pt-1'>
                  {paymentMethods.length > 1 && (
                    <div className='flex gap-2'>
                      {paymentMethods.map((m) => (
                        <Button
                          key={m.id}
                          size='sm'
                          aria-pressed={method === m.id}
                          variant={method === m.id ? 'default' : 'outline'}
                          onClick={() => setMethod(m.id)}
                        >
                          {m.label}
                        </Button>
                      ))}
                    </div>
                  )}
                  <label
                    htmlFor={`payment-reference-${booking.id}`}
                    className='font-medium'
                  >
                    Payment reference
                  </label>
                  <Input
                    id={`payment-reference-${booking.id}`}
                    className='min-h-11'
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder={t('phase2.reference_example')}
                    autoComplete='off'
                    aria-describedby={`payment-reference-help-${booking.id}`}
                  />
                  <p
                    id={`payment-reference-help-${booking.id}`}
                    className='text-xs text-muted-foreground'
                  >
                    {t('phase2.reference_help')}
                  </p>
                </div>
                <div className='flex flex-wrap gap-2 pt-1'>
                  <Button
                    className='min-h-11 w-full sm:w-auto'
                    onClick={markPaid}
                    disabled={reference.trim().length < 4}
                  >
                    I paid — send reference for checking
                  </Button>
                </div>
              </>
            ) : (
              <p className='text-muted-foreground'>
                Payments are not set up yet, so there is no account to pay into.
                Do not pay anyone for this booking. Call{' '}
                <a
                  href='tel:+251995270894'
                  className='font-semibold text-brand underline-offset-4 hover:underline'
                >
                  0995270894
                </a>
                <Link
                  to='/help-center'
                  className='inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline'
                >
                  {t('phase3.help_answers')}
                </Link>{' '}
                or email help@abqi.et and we will help you.
              </p>
            )}
          </div>
        )}

        {booking.status === 'awaiting_verification' && (
          <div className='space-y-2 rounded-xl border p-3 text-sm text-muted-foreground'>
            <p className='flex items-center gap-1.5 font-medium text-foreground'>
              <Clock3 className='size-4 text-warning' aria-hidden='true' />
              {t('phase2.admin_checking_title')}
            </p>
            <p>{t('phase2.admin_checking_body')}</p>
            <Button size='sm' variant='outline' className='min-h-11' asChild>
              <Link to='/notifications'>{t('nav.notifications')}</Link>
            </Button>
          </div>
        )}

        {booking.status === 'confirmed' && (
          <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal/20 bg-teal/5 p-3 text-sm'>
            <span className='text-muted-foreground'>
              {booking.classLink
                ? 'Your teacher added a class link.'
                : 'Join from My Lessons video class.'}
            </span>
            {booking.classLink ? (
              <Button size='sm' asChild>
                <a href={booking.classLink} target='_blank' rel='noreferrer'>
                  Join class
                </a>
              </Button>
            ) : (
              <Button size='sm' asChild>
                <Link
                  to='/video-class/$bookingId'
                  params={{ bookingId: booking.id }}
                >
                  Join video class
                </Link>
              </Button>
            )}
          </div>
        )}

        {booking.note && booking.status !== 'accepted' && (
          <p className='text-sm text-muted-foreground'>
            {booking.note
              .split('\n')
              .filter((l) => !l.startsWith('Payment reference:'))
              .join(' ')}
          </p>
        )}

        <div className='flex flex-wrap gap-2 border-t pt-3'>
          <MessageBookingButton
            bookingId={booking.id}
            bookingStatus={booking.status}
          />
          {booking.status === 'completed' && (
            <Button size='sm' asChild>
              <Link to='/lessons'>
                <Star className='me-1 size-4' /> Rate lesson
              </Link>
            </Button>
          )}
          {booking.status === 'requested' && (
            <Button
              size='sm'
              variant='outline'
              onClick={() => setDisputeOpen(true)}
            >
              Cancel request
            </Button>
          )}
          <Button
            size='sm'
            variant='ghost'
            onClick={() => {
              window.location.href =
                'mailto:help@abqi.et?subject=' +
                encodeURIComponent('Abqi booking report') +
                '&body=' +
                encodeURIComponent(
                  'Booking: ' + booking.id + '\nWhat happened: '
                )
            }}
          >
            <AlertTriangle className='me-1 size-4' /> Report
          </Button>
        </div>
      </CardContent>

      <ConfirmDialog
        open={disputeOpen}
        onOpenChange={setDisputeOpen}
        title='Cancel this request?'
        desc='The teacher will see this in their bookings. You can request the lesson again later if the time is still free.'
        confirmText='Cancel request'
        destructive
        handleConfirm={cancelRequest}
      />
    </Card>
  )
}

export function BookingsPage() {
  const { t } = useI18n()
  const [tab, setTab] = useState<string>('waiting')
  const [apiBookings, setApiBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchMyBookings().then((result) => {
      setApiBookings(result.bookings.map(fromReal))
      setLoadError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  // Initial load: the state already starts as 'loading', so the effect only
  // needs to kick off the fetch — it must not call setState synchronously.
  useEffect(() => {
    let cancelled = false
    fetchMyBookings().then((result) => {
      if (cancelled) return
      setApiBookings(result.bookings.map(fromReal))
      setLoadError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const all = apiBookings

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const def of TABS) {
      map.set(
        def.id,
        all.filter((booking) => def.statuses.includes(booking.status)).length
      )
    }
    return map
  }, [all])

  return (
    <>
      <PageHero art='learning'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Bookings
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Your lesson bookings
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          How it works: 1 Request → 2 Teacher accepts → 3 Pay → 4 Admin checks
          payment → 5 Confirmed.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-5 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load your bookings
            </p>
            <p className='mt-1 text-muted-foreground'>{loadError}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {status === 'loading' ? (
          <div className='space-y-4'>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className='h-32 w-full rounded-2xl' />
            ))}
          </div>
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className='no-scrollbar flex h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto sm:flex-wrap'>
              {TABS.map((def) => (
                <TabsTrigger
                  key={def.id}
                  value={def.id}
                  className='shrink-0 gap-1'
                >
                  {def.label}
                  <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                    {counts.get(def.id) ?? 0}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>

            {TABS.map((def) => {
              const list = all.filter((booking) =>
                def.statuses.includes(booking.status)
              )
              return (
                <TabsContent key={def.id} value={def.id} className='mt-4'>
                  {list.length === 0 ? (
                    <div className='rounded-2xl border bg-card p-8 text-center'>
                      <p className='font-medium'>{t('easy.no_bookings')}</p>
                      <p className='mx-auto mt-1 max-w-md text-sm text-muted-foreground'>
                        {t('easy.no_bookings_next')}
                      </p>
                      <div className='mt-4 flex flex-wrap items-center justify-center gap-2'>
                        <Button asChild className='min-h-11'>
                          <Link to='/teachers'>{t('nav.find_teachers')}</Link>
                        </Button>
                        <Button asChild variant='outline' className='min-h-11'>
                          <a href='tel:+251995270894'>
                            {t('easy.need_help_call')} 0995270894
                          </a>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className='space-y-4'>
                      {list.map((booking) => (
                        <BookingCard
                          key={booking.id}
                          booking={booking}
                          onChanged={load}
                        />
                      ))}
                    </div>
                  )}
                </TabsContent>
              )
            })}
          </Tabs>
        )}
      </main>
    </>
  )
}
