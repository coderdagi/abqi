import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CalendarDays,
  ClipboardCheck,
  MapPin,
  UserRound,
  Video,
} from 'lucide-react'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { MessageBookingButton } from '@/components/message-booking-button'

const STATUS_LABEL: Record<string, string> = {
  requested: 'Requested',
  accepted: 'Accepted — payment next',
  awaiting_verification: 'Payment checking',
  confirmed: 'Confirmed',
  completed: 'Completed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

/**
 * Dedicated My Lessons page (own page): every lesson for the signed-in
 * student / parent / teacher / admin, with schedule + status, a Join
 * video class button for confirmed online lessons (opens the video-class
 * page, then Jitsi on meet.ffmuc.net in a new tab), and an In-person link
 * for face-to-face lessons.
 */
export function MyLessonsPage() {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchMyBookings().then((result) => {
      setBookings(result.bookings)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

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

  const upcoming = bookings.filter((b) =>
    ['requested', 'accepted', 'awaiting_verification', 'confirmed'].includes(
      b.status
    )
  )
  const past = bookings.filter((b) =>
    ['completed', 'declined', 'cancelled', 'refunded'].includes(b.status)
  )

  function renderLesson(lesson: Booking) {
    const isOnline = lesson.format === 'Online'
    const canJoinVideo = isOnline && lesson.status === 'confirmed'
    return (
      <div key={lesson.id} className='space-y-3 rounded-xl border p-4'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div className='min-w-0'>
            <p className='font-semibold'>
              {lesson.subject} · {lesson.teacherName}
            </p>
            <p className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground'>
              <span className='inline-flex items-center gap-1'>
                <UserRound className='size-4' /> {lesson.childName}
              </span>
              <span className='inline-flex items-center gap-1'>
                <CalendarDays className='size-4' /> {lesson.date} ·{' '}
                {lesson.time}
              </span>
              <span>{isOnline ? 'Online video' : 'In person'}</span>
              {!isOnline && lesson.area && <span>{lesson.area}</span>}
            </p>
          </div>
          <Badge
            variant={lesson.status === 'confirmed' ? 'default' : 'secondary'}
          >
            {STATUS_LABEL[lesson.status] ?? lesson.status}
          </Badge>
        </div>

        <div className='flex flex-wrap gap-2'>
          {canJoinVideo && (
            <Button asChild className='min-h-11'>
              <Link
                to='/video-class/$bookingId'
                params={{ bookingId: lesson.id }}
              >
                <Video className='me-1 size-4' /> Join video class
              </Link>
            </Button>
          )}
          {isOnline &&
            lesson.status !== 'confirmed' &&
            lesson.status !== 'completed' && (
              <p className='text-sm text-muted-foreground'>
                Video class opens after the teacher accepts and payment is
                approved.
              </p>
            )}
          {!isOnline && lesson.status === 'confirmed' && (
            <Button asChild className='min-h-11'>
              <Link to='/in-person'>
                <MapPin className='me-1 size-4' /> In-person: address, location,
                attendance
              </Link>
            </Button>
          )}
          <Button variant='outline' asChild className='min-h-11'>
            <Link to='/attendance'>
              <ClipboardCheck className='me-1 size-4' /> Attendance
            </Link>
          </Button>
          <MessageBookingButton
            bookingId={lesson.id}
            bookingStatus={lesson.status}
          />
          <Button variant='ghost' asChild className='min-h-11'>
            <Link to='/bookings'>Booking details</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <Header />
      <Main className='mx-auto w-full max-w-4xl space-y-4 pb-28 sm:pb-8'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div>
            <h1 className='flex items-center gap-2 text-2xl font-semibold'>
              <Video className='size-6' /> My Lessons
            </h1>
            <p className='mt-1 max-w-2xl text-sm text-muted-foreground'>
              All your lessons on one page. Confirmed online lessons have a Join
              video class button; in-person lessons open address, location and
              attendance.
            </p>
          </div>
          <div className='flex flex-wrap gap-2'>
            <Button variant='outline' asChild>
              <Link to='/video-class'>
                <Video className='me-1 size-4' /> Video class
              </Link>
            </Button>
            <Button variant='outline' asChild>
              <Link to='/in-person'>
                <MapPin className='me-1 size-4' /> In-person
              </Link>
            </Button>
          </div>
        </div>

        {status === 'loading' && <LoadingState rows={3} />}
        {status === 'error' && (
          <EmptyState
            tone='error'
            title='Could not load your lessons'
            description={error ?? undefined}
            action={{ label: 'Try again', onClick: load }}
            secondaryAction={{ label: 'Go to Bookings', to: '/bookings' }}
          />
        )}

        {status === 'ready' && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Upcoming lessons</CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                {upcoming.length === 0 ? (
                  <EmptyState
                    title='No upcoming lessons yet'
                    description='Find a teacher and book a lesson. After the teacher accepts and payment is approved, Join video class appears here.'
                    action={{ label: 'Find a teacher', to: '/teachers' }}
                    secondaryAction={{
                      label: 'Go to Bookings',
                      to: '/bookings',
                    }}
                  />
                ) : (
                  upcoming.map(renderLesson)
                )}
              </CardContent>
            </Card>

            {past.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Past lessons</CardTitle>
                </CardHeader>
                <CardContent className='space-y-3'>
                  {past.map(renderLesson)}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </Main>
    </>
  )
}
