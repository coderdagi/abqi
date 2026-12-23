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
  labelKey: string
  statuses: readonly Status[]
}

const TABS: TabDef[] = [
  { id: 'waiting', labelKey: 'phase4.tab_waiting', statuses: ['requested'] },
  { id: 'to_pay', labelKey: 'phase4.status_accepted', statuses: ['accepted'] },
  {
    id: 'checking',
    labelKey: 'phase4.timeline_checking',
    statuses: ['awaiting_verification'],
  },
  { id: 'confirmed', labelKey: 'phase4.status_confirmed', statuses: ['confirmed'] },
  { id: 'past', labelKey: 'phase4.tab_past', statuses: ['completed', 'refunded'] },
  {
    id: 'cancelled',
    labelKey: 'phase4.status_cancelled',
    statuses: ['cancelled', 'declined'],
  },
]

const STATUS_BADGE: Record<Status, { labelKey: string; className: string }> = {
  requested: {
    labelKey: 'phase4.status_requested',
    className: 'bg-muted text-muted-foreground',
  },
  accepted: {
    labelKey: 'phase4.status_accepted',
    className: 'bg-tint-butter text-warning',
  },
  awaiting_verification: {
    labelKey: 'phase4.status_checking',
    className: 'bg-tint-butter text-warning',
  },
  confirmed: {
    labelKey: 'phase4.status_confirmed',
    className: 'bg-tint-mint text-success',
  },
  completed: {
    labelKey: 'phase4.status_completed',
    className: 'bg-muted text-muted-foreground',
  },
  declined: {
    labelKey: 'phase4.status_declined',
    className: 'bg-destructive/10 text-destructive',
  },
  cancelled: {
    labelKey: 'phase4.status_cancelled',
    className: 'bg-muted text-muted-foreground',
  },
  refunded: {
    labelKey: 'phase4.status_refunded',
    className: 'bg-tint-mint text-success',
  },
}

const TIMELINE: Status[] = [
  'requested',
  'accepted',
  'awaiting_verification',
  'confirmed',
]

function Timeline({ status }: { status: Status }) {
  const { t } = useI18n()
  const currentIndex = TIMELINE.indexOf(status)
  if (currentIndex === -1) return null
  const labels = [
    t('phase4.timeline_requested'),
    t('phase4.timeline_accepted'),
    t('phase4.timeline_checking'),
    t('phase4.status_confirmed'),
  ]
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
      toast.error(t('phase4.payments_not_configured'))
      return
    }
    if (trimmed.length < 4) {
      toast.error(t('phase4.enter_reference'))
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
      toast.success(t('phase4.request_cancelled'))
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
              {t('phase4.with_teacher', {
                subject: booking.subject,
                name: booking.teacher,
              })}
            </p>
            <p className='text-sm text-muted-foreground'>{booking.id}</p>
          </div>
          <Badge className={cn('rounded-full', badge.className)}>
            {t(badge.labelKey)}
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
              <Clock3 className='size-4 text-warning' />{' '}
              {t('phase4.pay_within')}
            </p>
            {paymentsConfigured ? (
              <>
                <div className='space-y-1 text-muted-foreground'>
                  {paymentMethods.map((method) => (
                    <p key={method.id}>
                      {method.label}: {method.account}
                      {method.accountName
                        ? ` · ${t('phase4.account_name_label', { name: method.accountName })}`
                        : ''}
                    </p>
                  ))}
                  <p className='font-medium text-foreground'>
                    {t('phase4.amount', { amount: booking.priceEtb })}
                  </p>
                  <p>{t('phase4.name_match')}</p>
                </div>
                <div className='space-y-1.5 pt-1'>
                  <label
                    htmlFor={`payment-reference-${booking.id}`}
                    className='font-medium'
                  >
                    {t('phase4.txn_reference')}
                  </label>
                  <Input
                    id={`payment-reference-${booking.id}`}
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder={t('phase4.txn_placeholder')}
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
                        {t('phase4.paid_with')}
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
                    className='min-h-11'
                    onClick={markPaid}
                    disabled={paying || reference.trim().length < 4}
                  >
                    {paying ? t('phase4.saving') : t('phase4.i_have_paid')}
                  </Button>
                </div>
              </>
            ) : (
              <p className='text-muted-foreground'>
                {t('phase4.payments_unconfigured_body')}
              </p>
            )}
          </div>
        )}

        {booking.status === 'awaiting_verification' && (
          <div className='space-y-1 rounded-xl border p-3 text-sm text-muted-foreground'>
            <p className='font-medium text-foreground'>
              {t('phase4.awaiting_admin')}
            </p>
            <p>{t('phase4.awaiting_admin_body')}</p>
          </div>
        )}

        {booking.status === 'confirmed' && (
          <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal/20 bg-teal/5 p-3 text-sm'>
            <span className='text-muted-foreground'>
              {t('phase4.class_link_note')}
            </span>
            <Button size='sm' className='min-h-11' asChild>
              <Link to='/lessons'>{t('phase4.join_class')}</Link>
            </Button>
          </div>
        )}

        {booking.note && booking.status !== 'accepted' && (
          <p className='text-sm text-muted-foreground'>{booking.note}</p>
        )}

        <div className='flex flex-wrap gap-2 border-t pt-3'>
          {booking.status === 'completed' && (
            <Button size='sm' className='min-h-11' asChild>
              <Link to='/lessons'>
                <Star className='me-1 size-4' /> {t('phase4.rate_lesson')}
              </Link>
            </Button>
          )}
          {booking.status === 'requested' && (
            <Button
              size='sm'
              variant='outline'
              className='min-h-11'
              onClick={() => setDisputeOpen(true)}
            >
              {t('phase4.cancel_request')}
            </Button>
          )}
          <Button
            size='sm'
            variant='ghost'
            className='min-h-11'
            aria-expanded={reportOpen}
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
              className='min-h-11'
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
        title={t('phase4.cancel_request_title')}
        desc={t('phase4.cancel_request_desc')}
        confirmText={t('phase4.cancel_request')}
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
          {t('nav.bookings')}
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          {t('phase4.bookings_title')}
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          {t('phase4.bookings_sub')}
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-5 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive' role='alert'>
              {t('phase4.bookings_load_failed')}
            </p>
            <p className='mt-1 text-muted-foreground'>{loadError}</p>
            <Button
              className='mt-2 min-h-11'
              size='sm'
              variant='outline'
              onClick={load}
            >
              {t('phase3.retry')}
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
                  {t(def.labelKey)}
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
                      {t('phase4.no_bookings_tab')}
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
