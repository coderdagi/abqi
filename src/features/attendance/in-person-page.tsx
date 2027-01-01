import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ClipboardList, MapPin } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { AttendanceSections } from './index'
import { InPersonPanel } from './in-person-panel'
import { TravelPanel } from './travel-panel'

/**
 * Dedicated in-person page: everything for face-to-face lessons in one
 * place — meeting address, optional location sharing, QR/code check-in,
 * teacher present confirmation and attendance history.
 */
export function InPersonPage() {
  const role = useAuthStore((s) => s.auth.user?.role[0])
  const isStaff = role === 'admin' || role === 'owner'
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchMyBookings().then((b) => {
      setBookings(b.bookings)
      setLoading(false)
    })
  }, [])

  const inPersonLessons = bookings.filter(
    (b) => b.format === 'In person' && (b.status === 'confirmed' || b.status === 'completed')
  )

  return (
    <>
      <Header />
      <Main className='space-y-4 pb-28 sm:pb-8'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div>
            <h1 className='flex items-center gap-2 text-2xl font-semibold'>
              <MapPin className='size-6' /> In-person lessons
            </h1>
            <p className='mt-1 max-w-2xl text-sm text-muted-foreground'>
              Meeting address, location sharing and attendance for
              face-to-face lessons — all on this page. Location is always
              optional: shared only when you tap, only with the other person
              in the lesson, and it stops by itself after 1 hour.
            </p>
          </div>
          {isStaff && (
            <Button variant='outline' asChild>
              <Link to='/admin/bookings'>
                <ClipboardList className='me-1 size-4' /> Admin attendance list
              </Link>
            </Button>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Your in-person lessons</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3'>
            {loading ? (
              <p className='text-sm text-muted-foreground'>Loading…</p>
            ) : inPersonLessons.length === 0 ? (
              <div className='space-y-3'>
                <p className='text-sm text-muted-foreground'>
                  No confirmed in-person lessons yet. Book a teacher, choose
                  “In person”, and after the teacher accepts and payment is
                  approved, the meeting address, location sharing and
                  attendance for that lesson appear here.
                </p>
                <Button asChild>
                  <Link to='/teachers'>Find a teacher</Link>
                </Button>
              </div>
            ) : (
              inPersonLessons.map((b) => (
                <div key={b.id} className='space-y-2 rounded-xl border p-3'>
                  <p className='text-sm'>
                    <strong>{b.subject}</strong> · {b.teacherName} ·{' '}
                    {b.childName} · {b.date} {b.time}
                  </p>
                  <InPersonPanel booking={b} />
                  <TravelPanel booking={b} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <AttendanceSections />
      </Main>
    </>
  )
}
