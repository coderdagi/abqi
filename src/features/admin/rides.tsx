import { useState } from 'react'
import { toast } from 'sonner'
import { apiPatch } from '@/lib/api'
import { rides as seedRides, type Ride, type RideStatus } from '@/lib/db'
import { mutate } from '@/lib/mutate'
import { useLiveState } from '@/lib/use-live'
import { LiveDataNotice } from '@/components/live-data-notice'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatCard, StatusBadge } from './components'

const RIDE_LIMIT = 300

const statusByRide: Record<
  RideStatus,
  { status: string; tone: 'warning' | 'danger' | 'success' | 'muted' }
> = {
  requested: { status: 'pending', tone: 'warning' },
  approved: { status: 'approved', tone: 'success' },
  rejected: { status: 'rejected · no receipt', tone: 'muted' },
  paid: { status: 'paid', tone: 'success' },
}

function buildClaims(list: Ride[]) {
  return list.map((ride) => {
    const overLimit = ride.claimEtb > RIDE_LIMIT
    const base = statusByRide[ride.status]
    return {
      id: ride.id,
      booking: ride.bookingRef,
      teacher: ride.teacherName,
      distance: `${ride.km} km`,
      fare: `ETB ${ride.claimEtb}`,
      limit: `ETB ${RIDE_LIMIT}`,
      status:
        ride.status === 'requested' && overLimit
          ? `${base.status} · above limit`
          : base.status,
      tone:
        ride.status === 'requested' && overLimit
          ? ('danger' as const)
          : base.tone,
      pending: ride.status === 'requested',
    }
  })
}

export function AdminRides() {
  // Bumped after every successful decision so useLive refetches the list.
  const [tick, setTick] = useState(0)
  // Live claims from the API, honest unavailable state when the API is not configured.
  const { data: rides, status: liveStatus, retry: retryLive } =
    useLiveState<Ride[]>(`/admin/rides?r=${tick}`, seedRides)
  const claims = buildClaims(rides)
  const pendingClaims = claims.filter((row) => row.pending)
  const aboveLimit = claims.filter((row) => row.tone === 'danger').length

  function decide(id: string, booking: string, action: 'approve' | 'reject') {
    const label = action === 'approve' ? 'approved' : 'rejected'
    mutate(
      () => apiPatch(`/admin/rides/${id}`, { action }),
      () => toast.success(`${booking} ride ${label} (demo)`)
    )
      .then((result) => {
        if (result) {
          toast.success(`${booking} ride ${label}`)
          setTick((t) => t + 1)
        }
      })
      .catch(() => toast.error(`Could not ${action} this ride`))
  }

  return (
    <>
      <AdminHeader
        title='Rides'
        subtitle='Travel support for in-person lessons over 5 km.'
      />
      <PageMain>
        <LiveDataNotice status={liveStatus} retry={retryLive} />
        <div className='grid gap-4 sm:grid-cols-3'>
          <StatCard
            label='Budget used'
            value='41%'
            hint='ETB 4,100 of 10,000 · warn at 80%'
          />
          <StatCard
            label='Pending claims'
            value={String(pendingClaims.length)}
            hint={aboveLimit > 0 ? `${aboveLimit} above limit` : 'within limit'}
          />
          <StatCard
            label='Ride limit'
            value='ETB 300'
            hint='Lower of 300 ETB and Abqi share · owner may approve more'
          />
        </div>

        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Booking</TableHead>
                <TableHead>Teacher</TableHead>
                <TableHead>Distance</TableHead>
                <TableHead>Fare</TableHead>
                <TableHead>Limit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className='text-end'>Decision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {claims.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className='font-mono text-sm'>
                    {row.booking}
                  </TableCell>
                  <TableCell className='font-medium'>{row.teacher}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.distance}
                  </TableCell>
                  <TableCell>{row.fare}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.limit}
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={row.tone}>{row.status}</StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className='flex justify-end gap-2'>
                      <Button
                        size='sm'
                        disabled={!row.status.startsWith('pending')}
                        onClick={() => decide(row.id, row.booking, 'approve')}
                      >
                        Approve
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={!row.status.startsWith('pending')}
                        onClick={() => decide(row.id, row.booking, 'reject')}
                      >
                        Reject
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </PageMain>
    </>
  )
}
