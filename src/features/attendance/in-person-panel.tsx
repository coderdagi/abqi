import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ClipboardCheck, MapPin, Navigation, Square } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  fetchLocationShares,
  mapsLink,
  setMeetingAddress,
  shareMyLocation,
  stopSharingLocation,
  type LocationShare,
} from '@/lib/attendance'
import type { Booking } from '@/lib/bookings'
import { exactAddressLabel } from '@/lib/custom-address'
import { fetchOwnProfile } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/**
 * In-person lesson panel: exact meeting address (teacher sets it, shown
 * only to the confirmed booking's people) + opt-in live location.
 * Location is never tracked in the background: one tap shares once,
 * it expires automatically, and Stop clears it immediately.
 */
export function InPersonPanel({ booking }: { booking: Booking }) {
  const user = useAuthStore((s) => s.auth.user)
  const role = user?.role[0]
  const isTeacher = role === 'teacher' || role === 'admin' || role === 'owner'
  const [address, setAddress] = useState(booking.meetingAddress)
  const [savedAddress, setSavedAddress] = useState(booking.meetingAddress)
  const [shares, setShares] = useState<LocationShare[]>([])
  const [busy, setBusy] = useState(false)
  const [myId, setMyId] = useState<string | null>(null)

  function loadShares() {
    fetchLocationShares(booking.id).then(setShares)
  }
  useEffect(loadShares, [booking.id])
  useEffect(() => {
    fetchOwnProfile().then((profile) => setMyId(profile?.id ?? null))
  }, [])

  const myShare = shares.find((s) => s.sharerId === myId)
  const otherShares = shares.filter((s) => s.sharerId !== myId)

  async function saveAddress() {
    setBusy(true)
    const { error } = await setMeetingAddress(booking.id, address)
    setBusy(false)
    if (error) toast.error(error)
    else {
      setSavedAddress(address.trim())
      toast.success(
        "Meeting address saved. Only this lesson's people can see it."
      )
    }
  }

  async function share() {
    setBusy(true)
    const { error } = await shareMyLocation(booking.id, 60)
    setBusy(false)
    if (error) toast.error(error)
    else {
      toast.success('Location shared for 1 hour. Tap Stop sharing any time.')
      loadShares()
    }
  }

  async function stop() {
    setBusy(true)
    const { error } = await stopSharingLocation(booking.id)
    setBusy(false)
    if (error) toast.error(error)
    else {
      toast.success('Location sharing stopped and cleared.')
      loadShares()
    }
  }

  return (
    <div className='space-y-3 rounded-xl bg-primary-foreground/10 p-3 text-sm'>
      <p className='flex items-start gap-2'>
        <MapPin className='mt-0.5 size-4 shrink-0' />
        <span>
          {savedAddress
            ? savedAddress
            : booking.customAddress
              ? exactAddressLabel(booking.customAddress)
              : booking.area
                ? `${booking.area} — exact address not set yet`
                : 'Exact address not set yet'}
        </span>
      </p>

      {isTeacher && (
        <div className='flex flex-col gap-2 sm:flex-row'>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder='Exact meeting address (only this student/parent sees it)'
            aria-label='Exact meeting address'
            className='bg-background text-foreground'
          />
          <Button
            size='sm'
            variant='secondary'
            disabled={busy}
            onClick={saveAddress}
          >
            Save address
          </Button>
        </div>
      )}

      <div className='flex flex-wrap items-center gap-2'>
        {!myShare ? (
          <Button size='sm' variant='secondary' disabled={busy} onClick={share}>
            <Navigation className='me-1 size-4' /> Share my location (1 hour)
          </Button>
        ) : (
          <Button
            size='sm'
            variant='destructive'
            disabled={busy}
            onClick={stop}
          >
            <Square className='me-1 size-4' /> Stop sharing my location
          </Button>
        )}
        <Button size='sm' variant='ghost' asChild>
          <Link to='/in-person'>
            <ClipboardCheck className='me-1 size-4' /> In-person page
          </Link>
        </Button>
      </div>
      <p className='text-xs opacity-80'>
        Location is optional. It is shared only when you tap, only with the
        other person in this lesson, and it stops by itself after 1 hour. Abqi
        does not track you in the background.
      </p>

      {otherShares.map((s) => (
        <p key={s.sharerId} className='text-sm'>
          <a
            className='font-medium underline underline-offset-2'
            href={mapsLink(s.latitude, s.longitude)}
            target='_blank'
            rel='noreferrer'
          >
            Open shared location in Maps
          </a>{' '}
          <span className='opacity-80'>
            (shared until {new Date(s.expiresAt).toLocaleTimeString()})
          </span>
        </p>
      ))}
    </div>
  )
}
