import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { fetchMyBookings, updateBookingStatus, type Booking } from '@/lib/bookings'
import { paymentReferenceFromNote } from '@/lib/payment-config'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatusBadge } from './components'

function ageLabel(createdAt: string): { label: string; hours: number } {
  const hours = Math.max(
    0,
    Math.round((Date.now() - new Date(createdAt).getTime()) / 3600000)
  )
  return { label: hours < 1 ? '<1h' : `${hours}h`, hours }
}

export function AdminPayments() {
  const [queue, setQueue] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchMyBookings().then((result) => {
      setQueue(
        result.bookings.filter((b) => b.status === 'awaiting_verification')
      )
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  // Initial load: the state already starts as 'loading', so the effect only
  // needs to kick off the fetch — it must not call setState synchronously.
  useEffect(() => {
    let cancelled = false
    fetchMyBookings().then((result) => {
      if (cancelled) return
      setQueue(
        result.bookings.filter((b) => b.status === 'awaiting_verification')
      )
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function decide(booking: Booking, action: 'verify' | 'reject') {
    const nextStatus = action === 'verify' ? 'confirmed' : 'accepted'
    const { error: decideError } = await updateBookingStatus(
      booking.id,
      nextStatus,
      action === 'reject' ? 'Receipt rejected — please resubmit' : undefined
    )
    if (decideError) {
      toast.error(`Could not ${action} this payment: ${decideError}`)
      return
    }
    toast.success(
      `${booking.subject} booking ${action === 'verify' ? 'verified' : 'sent back for payment'}`
    )
    load()
  }

  return (
    <>
      <AdminHeader
        title='Payments'
        subtitle='Payments awaiting verification against the account statement.'
      />
      <PageMain>
        <div className='flex items-start gap-3 rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
          <ShieldCheck className='mt-0.5 size-4 shrink-0 text-warning' />
          <p>
            Check the real account statement before verifying.{' '}
            <span className='font-medium'>
              A screenshot alone is never proof.
            </span>{' '}
            A transaction number can only be used once.
          </p>
        </div>

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load the payment queue
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {status === 'loading' ? (
          <Skeleton className='h-48 w-full rounded-2xl' />
        ) : (
          <div className='overflow-x-auto rounded-2xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Child</TableHead>
                  <TableHead>Subject &amp; teacher</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead className='text-end'>Decision</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className='py-8 text-center text-muted-foreground'
                    >
                      No payments awaiting verification.
                    </TableCell>
                  </TableRow>
                ) : (
                  queue.map((row) => {
                    const age = ageLabel(row.createdAt)
                    return (
                      <TableRow key={row.id}>
                        <TableCell className='font-medium'>
                          {row.childName}
                        </TableCell>
                        <TableCell className='text-muted-foreground'>
                          {row.subject} · {row.teacherName}
                        </TableCell>
                        <TableCell>ETB {row.priceEtb}</TableCell>
                        <TableCell className='font-mono text-xs'>
                          {paymentReferenceFromNote(row.note) ??
                            'No reference saved'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            tone={age.hours >= 8 ? 'danger' : 'warning'}
                          >
                            {age.label}
                          </StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className='flex justify-end gap-2'>
                            <Button
                              size='sm'
                              onClick={() => decide(row, 'verify')}
                            >
                              Verify
                            </Button>
                            <Button
                              size='sm'
                              variant='outline'
                              onClick={() => decide(row, 'reject')}
                            >
                              Reject
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </PageMain>
    </>
  )
}
