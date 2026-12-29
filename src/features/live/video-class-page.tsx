import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, CalendarDays, ClipboardCheck, MapPin, UserRound, Video } from 'lucide-react'
import { fetchMyBookings, type Booking } from '@/lib/bookings'
import { getOrCreateLessonRoom } from '@/lib/live-rooms'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, LoadingState } from '@/components/empty-state'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { LiveRoomView } from './room-view'

export type BroadcastSearch = {
  room?: string
  title?: string
  subject?: string
  host?: string
  mode?: string
}

/**
 * Dedicated video-class page (own page, not a dialog).
 * - /video-class/$bookingId : one confirmed online lesson
 * - /video-class?room=...    : one broadcast live class
 * - /video-class             : your confirmed online lessons to join
 * The call itself opens on meet.ffmuc.net (Jitsi) in a new tab because
 * that provider blocks iframe embedding (verified 2026-12-29).
 */
export function VideoClassPage({
  bookingId,
  broadcast,
}: {
  bookingId?: string
  broadcast?: BroadcastSearch
}) {
  const navigate = useNavigate()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [roomId, setRoomId] = useState<string | null>(broadcast?.room ?? null)
  const [identity, setIdentity] = useState<{ userId: string; name: string } | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  const booking = bookingId ? bookings.find((b) => b.id === bookingId) : undefined
  const onlineLessons = bookings.filter(
    (b) => b.format === 'Online' && b.status === 'confirmed'
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [{ data: auth }, result] = await Promise.all([
        supabase.auth.getUser(),
        fetchMyBookings(),
      ])
      if (cancelled) return
      if (auth.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('name')
          .eq('id', auth.user.id)
          .maybeSingle()
        if (!cancelled)
          setIdentity({ userId: auth.user.id, name: profile?.name || 'You' })
      }
      if (result.error) {
        setError(result.error)
        setStatus('error')
        return
      }
      setBookings(result.bookings)
      setStatus('ready')

      if (bookingId) {
        const lesson = result.bookings.find((b) => b.id === bookingId)
        if (!lesson) {
          setError('This lesson was not found, or it is not your lesson.')
          setStatus('error')
          return
        }
        if (lesson.format !== 'Online') {
          setError('This is an in-person lesson. Open the In-person page for address, location and attendance.')
          setStatus('error')
          return
        }
        if (lesson.status !== 'confirmed') {
          setError('This lesson is not confirmed yet. The video class opens after the teacher accepts and payment is approved.')
          setStatus('error')
          return
        }
        if (!lesson.teacherId) {
          setError('No teacher is assigned to this lesson yet.')
          setStatus('error')
          return
        }
        const { room, error: roomError } = await getOrCreateLessonRoom({
          bookingId: lesson.id,
          teacherId: lesson.teacherId,
          teacherName: lesson.teacherName,
          title: `${lesson.subject} with ${lesson.teacherName}`,
          subject: lesson.subject,
        })
        if (cancelled) return
        if (roomError || !room) {
          setError(roomError || 'Could not prepare the video room. Try again.')
          setStatus('error')
          return
        }
        setRoomId(room.id)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [bookingId])

  const title = booking
    ? `${booking.subject} with ${booking.teacherName}`
    : broadcast?.title || 'Video class'
  const mode =
    broadcast?.mode === 'send-only' || broadcast?.mode === 'recv-only'
      ? broadcast.mode
      : 'send-recv'

  return (
    <>
      <Header />
      <Main className='mx-auto w-full max-w-4xl space-y-4 pb-28 sm:pb-8'>
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='ghost' size='sm' asChild>
            <Link to='/my-lessons'>
              <ArrowLeft className='me-1 size-4' /> My Lessons
            </Link>
          </Button>
          <Button variant='ghost' size='sm' asChild>
            <Link to='/lessons'>Lessons</Link>
          </Button>
          <Button variant='ghost' size='sm' asChild>
            <Link to='/attendance'>
              <ClipboardCheck className='me-1 size-4' /> Attendance
            </Link>
          </Button>
          <Button variant='ghost' size='sm' asChild>
            <Link to='/in-person'>
              <MapPin className='me-1 size-4' /> In-person
            </Link>
          </Button>
        </div>

        <div>
          <h1 className='flex items-center gap-2 text-2xl font-semibold'>
            <Video className='size-6' /> {title}
          </h1>
          {booking ? (
            <p className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground'>
              <span className='inline-flex items-center gap-1'>
                <UserRound className='size-4' /> Teacher: {booking.teacherName}
              </span>
              <span>Student: {booking.childName}</span>
              <span className='inline-flex items-center gap-1'>
                <CalendarDays className='size-4' /> {booking.date} · {booking.time}
              </span>
              <Badge>Confirmed · Online</Badge>
            </p>
          ) : broadcast?.room ? (
            <p className='mt-1 text-sm text-muted-foreground'>
              {[broadcast.subject, broadcast.host].filter(Boolean).join(' · ') ||
                'Live class'}
            </p>
          ) : (
            <p className='mt-1 text-sm text-muted-foreground'>
              Choose a confirmed online lesson to join its video class.
            </p>
          )}
        </div>

        {status === 'loading' && <LoadingState rows={2} />}

        {status === 'error' && (
          <EmptyState
            tone='error'
            title='Video class not ready'
            description={error ?? undefined}
            action={{ label: 'Go to My Lessons', to: '/my-lessons' }}
            secondaryAction={{ label: 'In-person page', to: '/in-person' }}
          />
        )}

        {status === 'ready' && !bookingId && !broadcast?.room && (
          <Card>
            <CardHeader>
              <CardTitle>Your online lessons</CardTitle>
            </CardHeader>
            <CardContent className='space-y-3'>
              {onlineLessons.length === 0 ? (
                <EmptyState
                  title='No confirmed online lessons yet'
                  description='When a teacher accepts your booking and payment is approved, your video class appears here and in My Lessons.'
                  action={{ label: 'Find a teacher', to: '/teachers' }}
                  secondaryAction={{ label: 'My Lessons', to: '/my-lessons' }}
                />
              ) : (
                onlineLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3'
                  >
                    <div className='text-sm'>
                      <p className='font-semibold'>
                        {lesson.subject} · {lesson.teacherName}
                      </p>
                      <p className='text-muted-foreground'>
                        {lesson.childName} · {lesson.date} · {lesson.time}
                      </p>
                    </div>
                    <Button asChild className='min-h-11'>
                      <Link
                        to='/video-class/$bookingId'
                        params={{ bookingId: lesson.id }}
                      >
                        <Video className='me-1 size-4' /> Join video class
                      </Link>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {status === 'ready' && (bookingId || broadcast?.room) && (
          <Card>
            <CardHeader>
              <CardTitle>Join the video class</CardTitle>
            </CardHeader>
            <CardContent>
              {roomId && identity ? (
                <LiveRoomView
                  roomId={roomId}
                  userId={identity.userId}
                  name={identity.name}
                  mode={mode}
                  onLeave={() => navigate({ to: '/my-lessons' })}
                />
              ) : (
                <p className='text-sm text-muted-foreground'>Preparing the room…</p>
              )}
              <p className='mt-3 text-xs text-muted-foreground'>
                Do not share the class link publicly — anyone with the exact
                link can join.
              </p>
            </CardContent>
          </Card>
        )}
      </Main>
    </>
  )
}
