import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  MapPin,
  Star,
  Upload,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchMyBookings,
  updateBookingStatus,
  type Booking as RealBooking,
  type BookingStatus as RealBookingStatus,
} from '@/lib/bookings'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHero } from '@/components/dashboard/page-hero'

type Status = RealBookingStatus

type Booking = {
  id: string
  subject: string
  teacher: string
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
    label: 'Checking receipt',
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
  const badge = STATUS_BADGE[booking.status]
  const [disputeOpen, setDisputeOpen] = useState(false)

  async function markPaid() {
    const { error } = await updateBookingStatus(
      booking.id,
      'awaiting_verification'
    )
    if (error) {
      toast.error(error)
      return
    }
    toast.success('Receipt submitted — verification target 12 hours')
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
            <div className='space-y-1 text-muted-foreground'>
              <p>Telebirr: 0911 234 567 · name: Abqi Platform</p>
              <p>CBE Birr: 1000 1234 5678 · name: Abqi Platform</p>
              <p className='font-medium text-foreground'>
                Amount: ETB {booking.priceEtb} · transaction numbers are used
                once
              </p>
            </div>
            <div className='flex flex-wrap gap-2 pt-1'>
              <Button
                size='sm'
                onClick={() =>
                  toast.info(
                    'Receipt file upload is not built yet — use "I have paid" to move this booking to review.'
                  )
                }
              >
                <Upload className='me-1 size-4' /> Upload receipt
              </Button>
              <Button size='sm' variant='outline' onClick={markPaid}>
                I have paid
              </Button>
            </div>
          </div>
        )}

        {booking.status === 'awaiting_verification' && (
          <div className='space-y-1 rounded-xl border p-3 text-sm text-muted-foreground'>
            <p className='font-medium text-foreground'>
              Receipt checking — target 12 hours
            </p>
            <p>
              An admin compares your receipt with the account statement. A
              screenshot alone is never proof.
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
            onClick={() =>
              toast.info('Reporting is not built yet — contact support instead.')
            }
          >
            <AlertTriangle className='me-1 size-4' /> Report
          </Button>
        </div>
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
