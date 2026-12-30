import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, Clock3, Info } from 'lucide-react'
import { fetchMyBookings, type Booking, type BookingStatus } from '@/lib/bookings'
import { formatBookingTotal } from '@/lib/pricing'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PageHero } from '@/components/dashboard/page-hero'

const PAYMENT_STATUS: Record<
  BookingStatus,
  { label: string; className: string } | null
> = {
  requested: null,
  accepted: { label: 'To pay', className: 'text-warning' },
  awaiting_verification: {
    label: 'Admin checking',
    className: 'text-warning',
  },
  confirmed: { label: 'Paid & confirmed', className: 'text-success' },
  completed: { label: 'Paid & confirmed', className: 'text-success' },
  declined: null,
  cancelled: null,
  refunded: { label: 'Refunded', className: 'text-muted-foreground' },
}

export function PaymentsPage() {
  const { t } = useI18n()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchMyBookings().then((result) => {
      setBookings(result.bookings)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }, [])

  const payable = bookings.filter((b) => PAYMENT_STATUS[b.status] !== null)

  const now = new Date()
  const paidThisMonth = bookings.filter((b) => {
    if (b.status !== 'confirmed' && b.status !== 'completed') return false
    const d = new Date(`${b.date}T00:00:00`)
    return (
      !Number.isNaN(d.getTime()) &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    )
  })
  const paidTotal = paidThisMonth.reduce((sum, b) => sum + b.priceEtb, 0)

  const awaitingChecking = bookings.filter(
    (b) => b.status === 'awaiting_verification'
  )
  const awaitingTotal = awaitingChecking.reduce(
    (sum, b) => sum + b.priceEtb,
    0
  )

  const stats = [
    {
      label: 'Verified lessons this month (by lesson date)',
      value: `ETB ${paidTotal.toLocaleString()}`,
      note: `${paidThisMonth.length} booking${paidThisMonth.length === 1 ? '' : 's'}`,
      icon: CheckCircle2,
      iconClass: 'text-success bg-tint-mint',
    },
    {
      label: 'Awaiting check',
      value: `ETB ${awaitingTotal.toLocaleString()}`,
      note: `${awaitingChecking.length} receipt${awaitingChecking.length === 1 ? '' : 's'} in review`,
      icon: Clock3,
      iconClass: 'text-warning bg-tint-butter',
    },
  ]

  return (
    <>
      <PageHero art='family'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            Family
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            Payments
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            See what you paid and what is still to pay. To pay, open the booking and follow the steps there. Admin checks every payment by hand before a booking is confirmed.
          </p>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load your payments
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
          </div>
        )}

        {status === 'loading' ? (
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className='h-24 w-full rounded-2xl' />
            ))}
          </div>
        ) : (
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {stats.map((stat) => (
              <Card key={stat.label}>
                <CardContent className='flex items-center gap-4 p-5'>
                  <span
                    className={`grid size-11 shrink-0 place-items-center rounded-2xl ${stat.iconClass}`}
                  >
                    <stat.icon className='size-5' />
                  </span>
                  <div className='min-w-0'>
                    <p className='text-sm text-muted-foreground'>
                      {stat.label}
                    </p>
                    <p className='mt-1 text-2xl font-semibold'>
                      {stat.value}{' '}
                      <span className='text-sm font-normal text-muted-foreground'>
                        {stat.note}
                      </span>
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {awaitingChecking.length > 0 && (
          <div className='space-y-2 rounded-2xl border bg-tint-butter/40 p-4 text-sm'>
            <p className='flex items-center gap-1.5 font-medium'>
              <Clock3 className='size-4 text-warning' aria-hidden='true' />
              {t('phase2.admin_checking_title')}
            </p>
            <p className='text-muted-foreground'>
              {t('phase2.admin_checking_body')}
            </p>
            <Button size='sm' variant='outline' className='min-h-11' asChild>
              <Link to='/notifications'>{t('nav.notifications')}</Link>
            </Button>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
          </CardHeader>
          <CardContent>
            {status === 'loading' ? (
              <Skeleton className='h-48 w-full rounded-2xl' />
            ) : payable.length === 0 ? (
              <div className='py-6 text-center'>
                <p className='font-medium'>{t('easy.no_payments')}</p>
                <p className='mx-auto mt-1 max-w-md text-sm text-muted-foreground'>
                  {t('easy.no_payments_next')}
                </p>
                <div className='mt-4 flex flex-wrap items-center justify-center gap-2'>
                  <Button asChild className='min-h-11'>
                    <Link to='/bookings'>{t('easy.go_bookings')}</Link>
                  </Button>
                  <Button asChild variant='outline' className='min-h-11'>
                    <Link to='/teachers'>{t('nav.find_teachers')}</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className='overflow-x-auto'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Subject</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Booking</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payable.map((booking) => {
                      const p = PAYMENT_STATUS[booking.status]!
                      return (
                        <TableRow key={booking.id}>
                          <TableCell className='font-medium'>
                            {booking.subject}
                          </TableCell>
                          <TableCell className='text-muted-foreground'>
                            {booking.date}
                          </TableCell>
                          <TableCell className='text-base font-semibold whitespace-nowrap'>
                            {formatBookingTotal(booking.priceEtb, booking.unitPriceEtb, booking.priceType, booking.priceQuantity)}
                          </TableCell>
                          <TableCell>
                            <span className={`text-sm font-medium ${p.className}`}>
                              {p.label}
                            </span>
                          </TableCell>
                          <TableCell className='text-muted-foreground'>
                            {booking.id}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className='flex flex-wrap items-center gap-2'>
          <Button asChild variant='outline' className='min-h-11'>
            <a href='tel:+251995270894'>
              <Info className='me-1 size-4' /> {t('easy.need_help_call')}{' '}
              0995270894
            </a>
          </Button>
          <Button asChild variant='outline' className='min-h-11'>
            <Link to='/help-center'>{t('phase3.help_answers')}</Link>
          </Button>
          <Button asChild variant='ghost' className='min-h-11'>
            <a href='mailto:help@abqi.et'>help@abqi.et</a>
          </Button>
        </div>
      </main>
    </>
  )
}
