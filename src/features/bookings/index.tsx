import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  MapPin,
  Star,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchMyBookings,
  updateBookingStatus,
  type Booking as RealBooking,
  type BookingStatus as RealBookingStatus,
} from '@/lib/bookings'
import { useI18n } from '@/lib/i18n'
import { paymentMethods, paymentsConfigured } from '@/lib/payment-config'
import {
  submitPaymentReceipt,
  submitSafetyReport,
  type PaymentReceiptMethod,
} from '@/lib/trust'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHero } from '@/components/dashboard/page-hero'

type Status = RealBookingStatus

type Booking = {
  id: string
  subject: string
  teacher: string
  teacherId: string | null
  date: string
  time: string
  format: 'Online' | 'In person'
  area?: string
  priceEtb: number
  status: Status
  note?: string
  rejectReason?: string
}

function fromReal(booking: RealBooking): Booking {
  return {
    id: booking.id,
    subject: booking.subject,
    teacher: booking.teacherName,
    teacherId: booking.teacherId,
    date: new Date(`${booking.date}T00:00:00`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    }),
    time: booking.time,
    format: booking.format,
    area: booking.area || undefined,
    priceEtb: booking.priceEtb,
    status: booking.status,
    note: booking.note || undefined,
    rejectReason: booking.rejectReason || undefined,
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
    label: 'Awaiting verification',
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
  const [disputeOpen, setDisputeOpen] = useState(false)
  const [reference, setReference] = useState('')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [method, setMethod] = useState<PaymentReceiptMethod>(
    paymentMethods[0]?.id ?? 'other'
  )
  const [paying, setPaying] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportText, setReportText] = useState('')
  const [reportBusy, setReportBusy] = useState(false)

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
    setPaying(true)
    // Real receipt path first: upload + payment_receipts row (unique
    // transaction reference). If the trust backend is not applied yet,
    // fall back to the reference-only path and say so honestly.
    const receipt = await submitPaymentReceipt({
      bookingId: booking.id,
      method,
      amountEtb: booking.priceEtb,
      txnReference: trimmed,
      file: receiptFile,
    })
    if (!receipt.ok && !receipt.unavailable) {
      setPaying(false)
      toast.error(receipt.error)
      return
    }
    const { error } = await updateBookingStatus(
      booking.id,
      'awaiting_verification',
      undefined,
      { reference: trimmed, existingNote: booking.note ?? '' }
    )
    setPaying(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(
      receipt.ok ? t('trust.receipt_saved') : t('trust.receipt_unavailable')
    )
    onChanged()
  }

  async function submitReport() {
    setReportBusy(true)
    const result = await submitSafetyReport({
      kind: 'safety',
      message: reportText,
      reportedUserId: booking.teacherId,
      bookingId: booking.id,
    })
    setReportBusy(false)
    if (result.ok) {
      toast.success(t('trust.report_sent'))
      setReportOpen(false)
      setReportText('')
      return
    }
    if (result.unavailable) {
      toast.info(t('trust.report_email_fallback'))
      window.location.href =
        'mailto:help@abqi.et?subject=' +
        encodeURIComponent('Abqi booking report') +
        '&body=' +
        encodeURIComponent(`Booking: ${booking.id}\n\n${reportText}`)
      return
    }
    toast.error(result.error)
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
          <span className='font-medium text-foreground'>
            ETB {booking.priceEtb}
          </span>
        </div>

        <Timeline status={booking.status} />

        {booking.status === 'accepted' && (
          <div className='space-y-2 rounded-xl border bg-tint-butter/40 p-3 text-sm'>
            <p className='flex items-center gap-1.5 font-medium'>
              <Clock3 className='size-4 text-warning' /> Pay within 24 hours
            </p>
            {paymentsConfigured ? (
              <>
                <div className='space-y-1 text-muted-foreground'>
                  {paymentMethods.map((method) => (
                    <p key={method.id}>
                      {method.label}: {method.account}
                      {method.accountName
                        ? ` · name: ${method.accountName}`
                        : ''}
                    </p>
                  ))}
                  <p className='font-medium text-foreground'>
                    Amount: ETB {booking.priceEtb}
                  </p>
                  <p>
                    Before you confirm, check the account name shown by your
                    payment app matches exactly. If it does not match, stop
                    and contact the Abqi team — do not pay.
                  </p>
                </div>
                <div className='space-y-1.5 pt-1'>
                  <label
                    htmlFor={`payment-reference-${booking.id}`}
                    className='font-medium'
                  >
                    Transaction reference
                  </label>
                  <Input
                    id={`payment-reference-${booking.id}`}
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder='Reference from your Telebirr / CBE confirmation'
                    autoComplete='off'
                  />
                  <p className='text-xs text-muted-foreground'>
                    {t('trust.receipt_upload_note')}
                  </p>
                  <div className='grid gap-2 sm:grid-cols-2'>
                    <div className='space-y-1.5'>
                      <label
                        htmlFor={`payment-method-${booking.id}`}
                        className='font-medium'
                      >
                        Paid with
                      </label>
                      <select
                        id={`payment-method-${booking.id}`}
                        className='w-full rounded-xl border border-border bg-background px-3 py-2 text-sm'
                        value={method}
                        onChange={(event) =>
                          setMethod(event.target.value as PaymentReceiptMethod)
                        }
                      >
                        {paymentMethods.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className='space-y-1.5'>
                      <label
                        htmlFor={`receipt-file-${booking.id}`}
                        className='font-medium'
                      >
                        {t('trust.receipt_file')}
                      </label>
                      <Input
                        id={`receipt-file-${booking.id}`}
                        type='file'
                        accept='.pdf,image/jpeg,image/png,image/webp'
                        onChange={(event) =>
                          setReceiptFile(event.target.files?.[0] ?? null)
                        }
                      />
                    </div>
                  </div>
                </div>
                <div className='flex flex-wrap gap-2 pt-1'>
                  <Button
                    size='sm'
                    onClick={markPaid}
                    disabled={paying || reference.trim().length < 4}
                  >
                    {paying ? 'Saving…' : 'I have paid — submit receipt'}
                  </Button>
                </div>
              </>
            ) : (
              <p className='text-muted-foreground'>
                Payments are not configured yet, so there is no account to pay
                into. Please contact the Abqi team at help@abqi.et before
                paying anyone for this booking.
              </p>
            )}
          </div>
        )}

        {booking.status === 'awaiting_verification' && (
          <div className='space-y-1 rounded-xl border p-3 text-sm text-muted-foreground'>
            <p className='font-medium text-foreground'>
              Awaiting admin verification
            </p>
            <p>
              An admin compares your saved transaction reference with the
              account statement. A screenshot alone is never proof.
            </p>
          </div>
        )}

        {booking.status === 'confirmed' && (
          <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal/20 bg-teal/5 p-3 text-sm'>
            <span className='text-muted-foreground'>
              Class link appears only after confirmation.
            </span>
            <Button size='sm' asChild>
              <Link to='/lessons'>Join class</Link>
            </Button>
          </div>
        )}

        {booking.note && booking.status !== 'accepted' && (
          <p className='text-sm text-muted-foreground'>{booking.note}</p>
        )}

        <div className='flex flex-wrap gap-2 border-t pt-3'>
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
            onClick={() => setReportOpen((open) => !open)}
          >
            <AlertTriangle className='me-1 size-4' /> {t('trust.report')}
          </Button>
        </div>

        {reportOpen && (
          <div className='space-y-2 rounded-xl border p-3'>
            <Textarea
              rows={3}
              value={reportText}
              onChange={(event) => setReportText(event.target.value)}
              placeholder={t('trust.report_placeholder')}
              aria-label={t('trust.report')}
            />
            <Button
              size='sm'
              onClick={submitReport}
              disabled={reportBusy || reportText.trim().length < 10}
            >
              {t('trust.report_submit')}
            </Button>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={disputeOpen}
        onOpenChange={setDisputeOpen}
        title='Cancel this request?'
        desc='The teacher will be notified. You can request the lesson again later if the time is still free.'
        confirmText='Cancel request'
        destructive
        handleConfirm={cancelRequest}
      />
    </Card>
  )
}

export function BookingsPage() {
  const [tab, setTab] = useState<string>('waiting')
  const [apiBookings, setApiBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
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
          Follow each booking from request to confirmation, payment and
          completion.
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
                    <div className='rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground'>
                      No bookings in this tab yet.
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
