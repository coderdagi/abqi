import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  MapPin,
  Star,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { fetchMyBookings, openBookingDispute, type Booking } from '@/lib/bookings'
import { getOrCreateLessonRoom } from '@/lib/live-rooms'
import { submitReview } from '@/lib/reviews'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHero } from '@/components/dashboard/page-hero'
import { LiveRoomDialog } from '@/features/live/room-dialog'

function StarPicker({
  value,
  onChange,
}: {
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className='flex gap-1' role='radiogroup' aria-label='Rating'>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type='button'
          role='radio'
          aria-checked={value === star}
          aria-label={`${star} star${star > 1 ? 's' : ''}`}
          onClick={() => onChange(star)}
          className='rounded p-1'
        >
          <Star
            className={
              star <= value
                ? 'size-6 fill-warning text-warning'
                : 'size-6 text-muted-foreground/40'
            }
          />
        </button>
      ))}
    </div>
  )
}

/** A lesson is a confirmed or completed booking, within 48h disputable. */
function canDispute(booking: Booking): boolean {
  if (booking.status !== 'completed' || booking.disputeOpened) return false
  const ageMs = Date.now() - new Date(booking.createdAt).getTime()
  return ageMs < 48 * 60 * 60 * 1000
}

export function LessonsPage() {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [disputeId, setDisputeId] = useState<string | null>(null)
  const [activeRoom, setActiveRoom] = useState<{ id: string; title: string } | null>(
    null
  )
  const [joining, setJoining] = useState<string | null>(null)
  const [rateId, setRateId] = useState('')
  const [bookings, setBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchMyBookings().then((result) => {
      setBookings(result.bookings)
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
      setBookings(result.bookings)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const upcoming = bookings.filter((b) => b.status === 'confirmed')
  const pastLessons = bookings.filter((b) => b.status === 'completed')
  // A lesson can only be rated once it has an assigned teacher — the real
  // review row needs a teacher_id to attach the rating and comment to.
  const unrated = pastLessons.filter((b) => b.rated === 0 && b.teacherId)
  const targetId = rateId || unrated[0]?.id || ''

  async function joinLessonRoom(lesson: Booking) {
    if (!lesson.teacherId) {
      toast.error('This lesson has no teacher assigned yet.')
      return
    }
    setJoining(lesson.id)
    const { room, error: roomError } = await getOrCreateLessonRoom({
      bookingId: lesson.id,
      teacherId: lesson.teacherId,
      teacherName: lesson.teacherName,
      title: `${lesson.subject} with ${lesson.teacherName}`,
      subject: lesson.subject,
    })
    setJoining(null)
    if (roomError || !room) {
      toast.error(roomError || 'Could not open the class')
      return
    }
    setActiveRoom({ id: room.id, title: room.title })
  }

  function copyLink(link: string) {
    navigator.clipboard
      ?.writeText(link)
      .then(() => toast.success('Class link copied'))
      .catch(() => toast.error('Could not copy the link'))
  }

  async function submitRating() {
    if (rating === 0) {
      toast.error('Choose 1 to 5 stars first')
      return
    }
    const lesson = unrated.find((b) => b.id === targetId)
    if (!targetId || !lesson || !lesson.teacherId) {
      toast.error('No unrated lesson left')
      return
    }
    const { error: rateError } = await submitReview({
      bookingId: targetId,
      teacherId: lesson.teacherId,
      stars: rating,
      body: comment.trim(),
    })
    if (rateError) {
      toast.error(rateError)
      return
    }
    toast.success(`Rating submitted: ${rating} star${rating > 1 ? 's' : ''}`)
    setRating(0)
    setComment('')
    load()
  }

  if (status === 'loading') {
    return (
      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className='h-32 w-full rounded-2xl' />
        ))}
      </main>
    )
  }

  return (
    <>
      <PageHero art='learning'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Lessons
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Your lessons
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Class links, agreed places, notes, homework and ratings.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load your lessons
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {/* Upcoming */}
        <section className='space-y-4'>
          <h2 className='text-lg font-semibold'>Upcoming</h2>
          {upcoming.length === 0 && (
            <p className='text-sm text-muted-foreground'>
              No confirmed lessons yet.
            </p>
          )}
          {upcoming.map((lesson) => (
            <Card
              key={lesson.id}
              className='overflow-hidden border-0 bg-primary text-primary-foreground'
            >
              <CardContent className='space-y-3 p-5'>
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div>
                    <p className='text-sm opacity-80'>
                      {lesson.format === 'Online'
                        ? 'Online class'
                        : 'In-person class'}
                    </p>
                    <p className='mt-1 text-lg font-semibold'>
                      {lesson.subject} with {lesson.teacherName}
                    </p>
                    <p className='text-sm opacity-80'>
                      {lesson.date} · {lesson.time}
                    </p>
                  </div>
                  <span className='rounded-full bg-primary-foreground/15 px-3 py-1 text-xs font-medium'>
                    Confirmed
                  </span>
                </div>

                {lesson.format === 'Online' ? (
                  <div className='space-y-2'>
                    <div className='flex flex-col gap-2 rounded-xl bg-primary-foreground/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between'>
                      <span className='text-xs sm:text-sm'>
                        Native Abqi video call — camera + mic, right in your
                        browser.
                      </span>
                      <Button
                        size='sm'
                        variant='secondary'
                        className='shrink-0'
                        disabled={joining === lesson.id}
                        onClick={() => joinLessonRoom(lesson)}
                      >
                        <Video className='me-1 size-4' />
                        {joining === lesson.id ? 'Opening…' : 'Join class'}
                      </Button>
                    </div>
                    {lesson.classLink && (
                      <div className='flex flex-col gap-2 rounded-xl bg-primary-foreground/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between'>
                        <span className='truncate font-mono text-xs sm:text-sm'>
                          {lesson.classLink}
                        </span>
                        <Button
                          size='sm'
                          variant='ghost'
                          className='shrink-0'
                          onClick={() => copyLink(lesson.classLink)}
                        >
                          <Copy className='me-1 size-4' /> Copy link
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className='flex items-center gap-2 rounded-xl bg-primary-foreground/10 p-3 text-sm'>
                    <MapPin className='size-4 shrink-0' />
                    {lesson.area || 'Agreed place to be confirmed'}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Past lessons */}
        <section className='space-y-4'>
          <h2 className='text-lg font-semibold'>Past lessons</h2>
          <div className='space-y-3'>
            {pastLessons.length === 0 && (
              <p className='text-sm text-muted-foreground'>
                No completed lessons yet.
              </p>
            )}
            {pastLessons.map((lesson) => (
              <Card key={lesson.id}>
                <CardContent className='space-y-3 p-4 sm:p-5'>
                  <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div>
                      <p className='font-semibold'>
                        {lesson.subject} · {lesson.teacherName}
                      </p>
                      <p className='text-sm text-muted-foreground'>
                        {lesson.date} · {lesson.id}
                      </p>
                    </div>
                    <Badge
                      className={
                        lesson.attended
                          ? 'bg-tint-mint text-success'
                          : 'bg-tint-butter text-warning'
                      }
                    >
                      {lesson.attended ? 'Attended' : 'Not attended'}
                    </Badge>
                  </div>

                  <div className='grid gap-2 text-sm sm:grid-cols-2'>
                    <p className='rounded-xl border p-3'>
                      <span className='block font-medium'>Notes</span>
                      <span className='text-muted-foreground'>
                        {lesson.notes || 'No notes yet'}
                      </span>
                    </p>
                    <p className='rounded-xl border p-3'>
                      <span className='block font-medium'>Homework</span>
                      <span className='text-muted-foreground'>
                        {lesson.homework || 'None assigned'}
                      </span>
                    </p>
                  </div>

                  <div className='flex flex-wrap items-center gap-2'>
                    {lesson.rated > 0 ? (
                      <span className='flex items-center gap-1 text-sm text-muted-foreground'>
                        Your rating:
                        <Star className='size-4 fill-warning text-warning' />
                        {lesson.rated}
                      </span>
                    ) : (
                      <span className='text-sm text-muted-foreground'>
                        Not rated yet
                      </span>
                    )}
                    <div className='ms-auto flex gap-2'>
                      {canDispute(lesson) && (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setDisputeId(lesson.id)}
                        >
                          <AlertTriangle className='me-1 size-4' /> Dispute
                        </Button>
                      )}
                      <Button
                        size='sm'
                        variant='ghost'
                        onClick={() =>
                          toast.info(
                            lesson.homework ||
                              'No homework has been assigned for this lesson.'
                          )
                        }
                      >
                        <ClipboardCheck className='me-1 size-4' /> Homework
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Rating */}
        <section>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Star className='size-5 text-warning' /> Rate a completed lesson
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                Rate within 48 hours of the lesson. Disputes close the rating
                window.
              </p>
            </CardHeader>
            <CardContent className='space-y-4'>
              {unrated.length > 0 ? (
                <div className='space-y-1.5'>
                  <label className='text-sm font-medium' htmlFor='rate-lesson'>
                    Lesson to rate
                  </label>
                  <select
                    id='rate-lesson'
                    value={targetId}
                    onChange={(event) => setRateId(event.target.value)}
                    className='block w-full rounded-xl border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none'
                  >
                    {unrated.map((lesson) => (
                      <option key={lesson.id} value={lesson.id}>
                        {lesson.subject} · {lesson.date} · {lesson.teacherName}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className='text-sm text-muted-foreground'>
                  No unrated lessons right now.
                </p>
              )}
              <div className='flex flex-wrap items-center gap-4'>
                <StarPicker value={rating} onChange={setRating} />
                <span className='text-sm text-muted-foreground'>
                  {rating > 0 ? `${rating} of 5` : 'No rating selected'}
                </span>
              </div>
              <Textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder='What went well? What should improve? (optional)'
                rows={3}
              />
              <div className='flex flex-wrap gap-2'>
                <Button onClick={submitRating} disabled={unrated.length === 0}>
                  <CheckCircle2 className='me-1 size-4' /> Submit rating
                </Button>
                <Button
                  variant='outline'
                  onClick={() =>
                    toast.info(
                      'Report by email: help@abqi.et — include the lesson date and teacher.'
                    )
                  }
                >
                  <AlertTriangle className='me-1 size-4' /> Report a problem
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <ConfirmDialog
        open={disputeId !== null}
        onOpenChange={(open) => {
          if (!open) setDisputeId(null)
        }}
        title='Dispute this lesson?'
        desc='A dispute must be opened within 48 hours of the lesson. An admin reviews the notes and decides — the lesson will not complete while the dispute is open.'
        confirmText='Open dispute'
        destructive
        handleConfirm={async () => {
          if (disputeId) {
            const { error: disputeError } = await openBookingDispute(disputeId)
            if (disputeError) {
              toast.error(disputeError)
            } else {
              toast.success('Dispute opened')
              load()
            }
          }
          setDisputeId(null)
        }}
      />

      <LiveRoomDialog
        open={activeRoom !== null}
        onOpenChange={(open) => {
          if (!open) setActiveRoom(null)
        }}
        roomId={activeRoom?.id ?? null}
        title={activeRoom?.title ?? 'Lesson'}
        mode='send-recv'
      />
    </>
  )
}
