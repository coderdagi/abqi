import { useCallback, useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import {
  decideTravel,
  fetchTravelRequests,
  markTravelPaid,
  type TravelRequest,
} from '@/lib/payouts'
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
import { AdminHeader, PageMain, StatCard, StatusBadge } from './components'

function etb(value: number | null) {
  return value == null ? '—' : `ETB ${value.toLocaleString()}`
}

const tone = {
  pending_teacher: 'warning',
  pending_admin: 'warning',
  approved: 'primary',
  rejected: 'danger',
  declined: 'danger',
  paid: 'success',
  cancelled: 'muted',
} as const

const label = {
  pending_teacher: 'Waiting teacher',
  pending_admin: 'Waiting admin',
  approved: 'Approved — pay fare',
  rejected: 'Rejected',
  declined: 'Teacher declined',
  paid: 'Paid',
  cancelled: 'Cancelled',
} as const

export function AdminRides() {
  const [travel, setTravel] = useState<TravelRequest[]>([])
  const [bookings, setBookings] = useState<Map<string, Booking>>(new Map())
  const [fares, setFares] = useState<Record<string, string>>({})
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [rows, bookingRows] = await Promise.all([
      fetchTravelRequests(),
      fetchMyBookings(),
    ])
    setTravel(rows.travel)
    setBookings(new Map(bookingRows.bookings.map((b) => [b.id, b])))
    setError(rows.error)
    setStatus(rows.error ? 'error' : 'ready')
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount, same pattern as other data pages
    void load()
  }, [load])

  async function run(
    id: string,
    fn: () => Promise<{ error: string | null }>,
    ok: string
  ) {
    setBusyId(id)
    const { error: runError } = await fn()
    setBusyId(null)
    if (runError) {
      toast.error(runError)
      return
    }
    toast.success(ok)
    void load()
  }

  const waitingAdmin = travel.filter((t) => t.status === 'pending_admin')
  const approved = travel.filter((t) => t.status === 'approved')
  const paidTotal = travel
    .filter((t) => t.status === 'paid')
    .reduce((sum, t) => sum + (t.approvedFareEtb ?? 0), 0)

  return (
    <>
      <AdminHeader
        title='Rides'
        subtitle='Travel support for confirmed in-person lessons. Approve the fare, send it, then mark paid with the reference.'
      />
      <PageMain>
        <div className='flex items-start gap-3 rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
          <ShieldCheck className='mt-0.5 size-4 shrink-0 text-warning' />
          <p>
            One open travel request per lesson. If the student/parent asked, the
            teacher accepts first; then admin approves a fare up to the
            estimate. Nobody approves or pays their own request. Every decision
            is audit-logged. Travel fares are paid separately — they are not
            part of teacher payout earnings.
          </p>
        </div>

        <div className='grid gap-4 sm:grid-cols-3'>
          <StatCard label='Waiting admin' value={waitingAdmin.length} />
          <StatCard label='Approved, to pay' value={approved.length} />
          <StatCard label='Fares paid total' value={etb(paidTotal)} />
        </div>

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>Could not load rides</p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button
              className='mt-2'
              size='sm'
              variant='outline'
              onClick={() => void load()}
            >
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
                  <TableHead>Lesson</TableHead>
                  <TableHead>Travel</TableHead>
                  <TableHead>Fare</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className='text-end'>Decision</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {travel.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className='py-8 text-center text-muted-foreground'
                    >
                      No travel requests yet. Teachers and students request from
                      a confirmed in-person lesson on the{' '}
                      <Link to='/in-person' className='underline'>
                        In-person page
                      </Link>
                      .
                    </TableCell>
                  </TableRow>
                ) : (
                  travel.map((row) => {
                    const booking = bookings.get(row.bookingId)
                    return (
                      <TableRow key={row.id}>
                        <TableCell className='font-medium'>
                          {booking
                            ? `${booking.subject} · ${booking.teacherName}`
                            : 'Lesson'}
                          <span className='block text-xs font-normal text-muted-foreground'>
                            {booking
                              ? `${booking.childName} · ${booking.date} ${booking.time}`
                              : row.bookingId.slice(0, 8)}
                          </span>
                        </TableCell>
                        <TableCell className='text-sm'>
                          {row.fromArea} → {row.toArea}
                          {row.note && (
                            <span className='block text-xs text-muted-foreground'>
                              {row.note}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className='text-sm'>
                          est. {etb(row.estimatedFareEtb)}
                          {row.approvedFareEtb != null && (
                            <span className='block text-muted-foreground'>
                              approved {etb(row.approvedFareEtb)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={tone[row.status]}>
                            {label[row.status]}
                          </StatusBadge>
                          {row.paidReference && (
                            <span className='block text-xs text-muted-foreground'>
                              ref {row.paidReference}
                            </span>
                          )}
                          {row.rejectReason && (
                            <span className='block text-xs text-destructive'>
                              {row.rejectReason}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {row.status === 'pending_admin' ? (
                            <div className='flex flex-col items-end gap-2'>
                              <div className='flex justify-end gap-2'>
                                <Input
                                  type='number'
                                  min={1}
                                  max={row.estimatedFareEtb}
                                  className='h-8 w-28 text-xs'
                                  placeholder={String(row.estimatedFareEtb)}
                                  aria-label='Approved fare ETB'
                                  value={fares[row.id] ?? ''}
                                  onChange={(e) =>
                                    setFares((r) => ({
                                      ...r,
                                      [row.id]: e.target.value,
                                    }))
                                  }
                                />
                                <Button
                                  size='sm'
                                  disabled={busyId === row.id}
                                  onClick={() =>
                                    run(
                                      row.id,
                                      () =>
                                        decideTravel(
                                          row.id,
                                          true,
                                          Math.floor(
                                            Number(
                                              fares[row.id] ||
                                                row.estimatedFareEtb
                                            )
                                          )
                                        ),
                                      'Travel fare approved.'
                                    )
                                  }
                                >
                                  Approve fare
                                </Button>
                                <Button
                                  size='sm'
                                  variant='outline'
                                  disabled={busyId === row.id}
                                  onClick={() =>
                                    run(
                                      row.id,
                                      () =>
                                        decideTravel(
                                          row.id,
                                          false,
                                          null,
                                          inputs[row.id]
                                        ),
                                      'Travel request rejected.'
                                    )
                                  }
                                >
                                  Reject
                                </Button>
                              </div>
                              <Input
                                className='h-8 w-64 text-xs'
                                placeholder='Reject reason (required to reject)'
                                value={inputs[row.id] ?? ''}
                                onChange={(e) =>
                                  setInputs((r) => ({
                                    ...r,
                                    [row.id]: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          ) : row.status === 'approved' ? (
                            <div className='flex flex-col items-end gap-2'>
                              <Button
                                size='sm'
                                disabled={busyId === row.id}
                                onClick={() =>
                                  run(
                                    row.id,
                                    () =>
                                      markTravelPaid(
                                        row.id,
                                        inputs[row.id] ?? ''
                                      ),
                                    'Travel fare marked paid.'
                                  )
                                }
                              >
                                Mark fare paid
                              </Button>
                              <Input
                                className='h-8 w-64 text-xs'
                                placeholder='Transfer reference (send money first)'
                                value={inputs[row.id] ?? ''}
                                onChange={(e) =>
                                  setInputs((r) => ({
                                    ...r,
                                    [row.id]: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          ) : (
                            <span className='block text-end text-xs text-muted-foreground'>
                              {new Date(row.createdAt).toLocaleDateString(
                                'en-GB'
                              )}
                            </span>
                          )}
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
