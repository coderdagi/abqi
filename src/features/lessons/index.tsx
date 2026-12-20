import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  MapPin,
  Star,
} from 'lucide-react'
import { toast } from 'sonner'
import { apiPatch } from '@/lib/api'
import { lessons as seedLessons, type Lesson } from '@/lib/db'
import { mutate } from '@/lib/mutate'
import { useLive } from '@/lib/use-live'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHero } from '@/components/dashboard/page-hero'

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

export function LessonsPage() {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [disputeId, setDisputeId] = useState<string | null>(null)
  // Bumped after every successful write so useLive refetches the list.
  const [tick, setTick] = useState(0)
  const [rateId, setRateId] = useState('')

  // Live lesson rows from the API, seed lessons when the backend is offline.
  const allLessons = useLive<Lesson[]>(`/lessons?r=${tick}`, seedLessons)
  const upcoming = allLessons.filter((lesson) => lesson.when !== undefined)
  const pastLessons = allLessons.filter((lesson) => lesson.date !== undefined)
  const unrated = pastLessons.filter((lesson) => (lesson.rated ?? 0) === 0)
  const targetId = rateId || unrated[0]?.id || ''

  function copyLink(link: string) {
    navigator.clipboard
      ?.writeText(link)
      .then(() => toast.success('Class link copied'))
      .catch(() => toast.error('Could not copy the link'))
  }

  function submitRating() {
    if (rating === 0) {
      toast.error('Choose 1 to 5 stars first')
      return
    }
    if (!targetId) {
      toast.error('No unrated lesson left')
      return
    }
    mutate(
      () => apiPatch(`/lessons/${targetId}`, { rated: rating }),
      () =>
        toast.success(
          `Rating submitted: ${rating} star${rating > 1 ? 's' : ''} (preview)`
        )
    )
      .then((result) => {
        if (result) {
          toast.success(
            `Rating submitted: ${rating} star${rating > 1 ? 's' : ''}`
          )
          setTick((t) => t + 1)
        }
        setRating(0)
        setComment('')
      })
      .catch(() => toast.error('Could not submit the rating'))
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
        {/* Upcoming */}
        <section className='space-y-4'>
          <h2 className='text-lg font-semibold'>Upcoming</h2>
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
                      {lesson.subject} with {lesson.teacher}
                    </p>
                    <p className='text-sm opacity-80'>{lesson.when}</p>
                  </div>
                  <span className='rounded-full bg-primary-foreground/15 px-3 py-1 text-xs font-medium'>
                    Confirmed
                  </span>
                </div>

                {lesson.format === 'Online' ? (
                  <div className='flex flex-col gap-2 rounded-xl bg-primary-foreground/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between'>
                    <span className='truncate font-mono text-xs sm:text-sm'>
                      {lesson.link}
                    </span>
                    <Button
                      size='sm'
                      variant='secondary'
                      className='shrink-0'
                      onClick={() => copyLink(lesson.link!)}
                    >
                      <Copy className='me-1 size-4' /> Copy link
                    </Button>
                  </div>
                ) : (
                  <div className='flex items-center gap-2 rounded-xl bg-primary-foreground/10 p-3 text-sm'>
                    <MapPin className='size-4 shrink-0' />
                    {lesson.place}
                  </div>
                )}
                <p className='text-xs opacity-70'>
                  The class link appears only after the booking is confirmed.
                </p>
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Past lessons */}
        <section className='space-y-4'>
          <h2 className='text-lg font-semibold'>Past lessons</h2>
          <div className='space-y-3'>
            {pastLessons.map((lesson) => (
              <Card key={lesson.id}>
                <CardContent className='space-y-3 p-4 sm:p-5'>
                  <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div>
                      <p className='font-semibold'>
                        {lesson.subject} · {lesson.teacher}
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
                        {lesson.notes}
                      </span>
                    </p>
                    <p className='rounded-xl border p-3'>
                      <span className='block font-medium'>Homework</span>
                      <span className='text-muted-foreground'>
                        {lesson.homework}
                      </span>
                    </p>
                  </div>

                  <div className='flex flex-wrap items-center gap-2'>
                    {(lesson.rated ?? 0) > 0 ? (
                      <span className='flex items-center gap-1 text-sm text-muted-foreground'>
                        Your rating:
                        <Star className='size-4 fill-warning text-warning' />
                        {lesson.rated ?? 0}
                      </span>
                    ) : (
                      <span className='text-sm text-muted-foreground'>
                        Not rated yet
                      </span>
                    )}
                    <div className='ms-auto flex gap-2'>
                      {lesson.canDispute && (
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
                          toast.success('Homework opened (preview)')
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
              {unrated.length > 0 && (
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
                        {lesson.subject} · {lesson.date} · {lesson.teacher}
                      </option>
                    ))}
                  </select>
                </div>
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
                <Button onClick={submitRating}>
                  <CheckCircle2 className='me-1 size-4' /> Submit rating
                </Button>
                <Button
                  variant='outline'
                  onClick={() =>
                    toast.success('Thanks — report submitted (preview)')
                  }
                >
                  <AlertTriangle className='me-1 size-4' /> Report a problem
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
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
        handleConfirm={() => {
          if (disputeId) {
            mutate(
              () => apiPatch(`/lessons/${disputeId}`, { dispute: true }),
              () => toast.success('Dispute opened (preview)')
            )
              .then((result) => {
                if (result) {
                  toast.success('Dispute opened')
                  setTick((t) => t + 1)
                }
              })
              .catch(() => toast.error('Could not open the dispute'))
          }
          setDisputeId(null)
        }}
      />
    </>
  )
}
