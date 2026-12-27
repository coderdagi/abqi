import { useEffect, useState } from 'react'
import {
  fetchMyBookings,
  type Booking,
  type BookingStatus,
} from '@/lib/bookings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

const statusTone: Record<
  BookingStatus,
  'muted' | 'success' | 'warning' | 'danger' | 'primary'
> = {
  requested: 'muted',
  accepted: 'primary',
  awaiting_verification: 'warning',
  confirmed: 'success',
  completed: 'success',
  declined: 'danger',
  cancelled: 'muted',
  refunded: 'muted',
}

const statusOptions: { value: BookingStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'awaiting_verification', label: 'Awaiting verification' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'completed', label: 'Completed' },
  { value: 'declined', label: 'Declined' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
]

export function AdminBookings() {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>(
    'all'
  )

  function load() {
    setStatus('loading')
    fetchMyBookings().then((result) => {
      setBookings(result.bookings)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  // Initial load: state already starts as 'loading', so the effect only
  // kicks off the fetch — it must not call setState synchronously.
  // Staff RLS lets admin/owner read every booking through this same query.
  useEffect(() => {
    let cancelled = false
    fetchMyBookings().then((result) => {
      if (cancelled) return
      setBookings(result.bookings)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const query = search.trim().toLowerCase()
  const visible = bookings.filter((booking) => {
    if (statusFilter !== 'all' && booking.status !== statusFilter) {
      return false
    }
    if (!query) return true
    return [booking.childName, booking.teacherName, booking.subject]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })

  return (
    <>
      <AdminHeader
        title='Bookings'
        subtitle='Every booking in Supabase, newest first.'
      />
      <PageMain>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <Input
            placeholder='Search learner, teacher or subject…'
            className='sm:max-w-xs'
            aria-label='Search bookings'
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            className='h-9 rounded-md border border-input bg-background px-3 text-sm dark:bg-background'
            aria-label='Filter by status'
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as BookingStatus | 'all')
            }
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load bookings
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
                  <TableHead>Learner</TableHead>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>When</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className='py-8 text-center text-muted-foreground'
                    >
                      {bookings.length === 0
                        ? 'No bookings yet. New bookings will appear here.'
                        : 'No bookings match this search or filter.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  visible.map((booking) => (
                    <TableRow key={booking.id}>
                      <TableCell className='font-medium'>
                        {booking.childName}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {booking.teacherName}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {booking.subject}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {booking.date} · {booking.time}
                      </TableCell>
                      <TableCell>
                        ETB {booking.priceEtb.toLocaleString('en-US')}
                      </TableCell>
                      <TableCell>
                        <div className='flex flex-wrap gap-1.5'>
                          <StatusBadge tone={statusTone[booking.status]}>
                            {booking.status.replace(/_/g, ' ')}
                          </StatusBadge>
                          {booking.disputeOpened && (
                            <StatusBadge tone='danger'>disputed</StatusBadge>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </PageMain>
    </>
  )
}
