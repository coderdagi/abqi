import { useCallback, useEffect, useState } from 'react'
import { Car } from 'lucide-react'
import { toast } from 'sonner'
import type { Booking } from '@/lib/bookings'
import { useI18n } from '@/lib/i18n'
import {
  cancelTravel,
  fetchTravelRequests,
  requestTravel,
  respondTravel,
  type TravelRequest,
} from '@/lib/payouts'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * Travel support for one confirmed in-person lesson. Either party can
 * request; a student/parent request needs the teacher to accept first,
 * then admin approves the fare and pays it (Admin → Rides). Students
 * never pay the teacher directly for travel.
 */
export function TravelPanel({ booking }: { booking: Booking }) {
  const { t } = useI18n()
  const [rows, setRows] = useState<TravelRequest[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [fromArea, setFromArea] = useState('')
  const [toArea, setToArea] = useState(booking.area)
  const [fare, setFare] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { travel } = await fetchTravelRequests()
    setRows(travel.filter((row) => row.bookingId === booking.id))
  }, [booking.id])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyId(data.user?.id ?? null))
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount
    void load()
  }, [load])

  const openRequest = rows.find((row) =>
    ['pending_teacher', 'pending_admin', 'approved'].includes(row.status)
  )

  async function send() {
    const value = Math.floor(Number(fare))
    if (!fromArea.trim() || !toArea.trim() || !value || value < 1) {
      toast.error(t('travel.fare'))
      return
    }
    setBusy(true)
    const { error } = await requestTravel({
      bookingId: booking.id,
      fromArea,
      toArea,
      estimatedFareEtb: value,
      note,
    })
    setBusy(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success(t('travel.send'))
    setOpen(false)
    void load()
  }

  async function act(fn: () => Promise<{ error: string | null }>) {
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) toast.error(error)
    else void load()
  }

  return (
    <div className='space-y-3 rounded-xl border bg-muted/30 p-3 text-sm'>
      <p className='flex items-center gap-2 font-medium'>
        <Car className='size-4' /> {t('travel.title')}
      </p>
      <p className='text-muted-foreground'>{t('travel.subtitle')}</p>

      {rows.length > 0 && (
        <div className='space-y-2'>
          <p className='font-medium'>{t('travel.my_requests')}</p>
          {rows.map((row) => (
            <div
              key={row.id}
              className='space-y-2 rounded-lg border bg-card p-3'
            >
              <div className='flex flex-wrap items-start justify-between gap-2'>
                <p>
                  {row.fromArea} → {row.toArea} · ETB{' '}
                  {row.estimatedFareEtb.toLocaleString()}
                  {row.approvedFareEtb != null && (
                    <>
                      {' '}
                      · {t('travel.approved_fare')} ETB{' '}
                      {row.approvedFareEtb.toLocaleString()}
                    </>
                  )}
                </p>
                <Badge
                  variant={row.status === 'paid' ? 'default' : 'secondary'}
                >
                  {t(`travel.st_${row.status}`)}
                </Badge>
              </div>
              {row.rejectReason && (
                <p className='text-destructive'>{row.rejectReason}</p>
              )}
              {row.status === 'pending_teacher' && row.teacherId === myId && (
                <div className='space-y-2'>
                  <div className='space-y-1.5'>
                    <Label htmlFor={`travel-reason-${row.id}`}>
                      {t('travel.decline_reason')}
                    </Label>
                    <Input
                      id={`travel-reason-${row.id}`}
                      className='min-h-11'
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    <Button
                      className='min-h-11'
                      disabled={busy}
                      onClick={() => act(() => respondTravel(row.id, true))}
                    >
                      {t('travel.accept')}
                    </Button>
                    <Button
                      variant='outline'
                      className='min-h-11'
                      disabled={busy}
                      onClick={() =>
                        act(() => respondTravel(row.id, false, reason))
                      }
                    >
                      {t('travel.decline')}
                    </Button>
                  </div>
                </div>
              )}
              {['pending_teacher', 'pending_admin'].includes(row.status) &&
                row.requestedBy === myId && (
                  <Button
                    variant='ghost'
                    className='min-h-11 text-destructive'
                    disabled={busy}
                    onClick={() => act(() => cancelTravel(row.id))}
                  >
                    {t('travel.cancel')}
                  </Button>
                )}
            </div>
          ))}
        </div>
      )}

      {!openRequest &&
        (open ? (
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor={`travel-from-${booking.id}`}>
                {t('travel.from')}
              </Label>
              <Input
                id={`travel-from-${booking.id}`}
                className='min-h-11'
                value={fromArea}
                onChange={(e) => setFromArea(e.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor={`travel-to-${booking.id}`}>
                {t('travel.to')}
              </Label>
              <Input
                id={`travel-to-${booking.id}`}
                className='min-h-11'
                value={toArea}
                onChange={(e) => setToArea(e.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor={`travel-fare-${booking.id}`}>
                {t('travel.fare')}
              </Label>
              <Input
                id={`travel-fare-${booking.id}`}
                type='number'
                min={1}
                className='min-h-11'
                value={fare}
                onChange={(e) => setFare(e.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor={`travel-note-${booking.id}`}>
                {t('travel.note')}
              </Label>
              <Input
                id={`travel-note-${booking.id}`}
                className='min-h-11'
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className='flex flex-wrap gap-2 sm:col-span-2'>
              <Button className='min-h-11' disabled={busy} onClick={send}>
                {t('travel.send')}
              </Button>
              <Button
                variant='outline'
                className='min-h-11'
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant='outline'
            className='min-h-11'
            onClick={() => setOpen(true)}
          >
            {t('travel.request')}
          </Button>
        ))}
    </div>
  )
}
