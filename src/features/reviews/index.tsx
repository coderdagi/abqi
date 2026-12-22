import { useEffect, useState } from 'react'
import { MessageSquareQuote, Star } from 'lucide-react'
import { toast } from 'sonner'
import { fetchMyReceivedReviews, replyToReview, type Review } from '@/lib/reviews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { PageHero } from '@/components/dashboard/page-hero'

function Stars({ value }: { value: number }) {
  return (
    <span className='flex items-center gap-1 text-sm font-medium'>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={
            i < value
              ? 'size-4 fill-warning text-warning'
              : 'size-4 text-muted-foreground/30'
          }
        />
      ))}
    </span>
  )
}

function ReplyBox({ review, onReplied }: { review: Review; onReplied: (review: Review) => void }) {
  const [draft, setDraft] = useState(review.reply?.body ?? '')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!draft.trim()) {
      toast.error('Write a short reply first')
      return
    }
    setSaving(true)
    const { reply, error } = await replyToReview(review.id, draft.trim())
    setSaving(false)
    if (error || !reply) {
      toast.error(error || 'Could not publish the reply')
      return
    }
    toast.success('Reply published')
    onReplied({ ...review, reply })
  }

  return (
    <div className='mt-3 space-y-2 border-t pt-3'>
      <p className='text-xs font-semibold tracking-wide text-muted-foreground uppercase'>
        {review.reply ? 'Edit your reply' : 'Reply publicly'}
      </p>
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder='Thank the learner, or address their feedback — this is shown publicly on your profile.'
        rows={2}
      />
      <Button size='sm' onClick={submit} disabled={saving}>
        <MessageSquareQuote className='me-1 size-4' />
        {review.reply ? 'Update reply' : 'Publish reply'}
      </Button>
    </div>
  )
}

export function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  function load() {
    setStatus('loading')
    fetchMyReceivedReviews().then((result) => {
      setReviews(result.reviews)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
  }

  useEffect(() => {
    let cancelled = false
    fetchMyReceivedReviews().then((result) => {
      if (cancelled) return
      setReviews(result.reviews)
      setError(result.error)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const average =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.stars, 0) / reviews.length
      : 0

  return (
    <>
      <PageHero art='teaching'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Reviews
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Reviews from your learners
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Real ratings and comments left after a completed lesson — reply
          publicly so future learners see your side too.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'loading' && (
          <div className='space-y-4'>
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className='h-32 w-full rounded-2xl' />
            ))}
          </div>
        )}

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load your reviews
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <>
            <Card>
              <CardContent className='flex flex-wrap items-center gap-4 p-5'>
                <Stars value={Math.round(average)} />
                <span className='text-lg font-semibold'>
                  {average.toFixed(1)} average
                </span>
                <span className='text-sm text-muted-foreground'>
                  from {reviews.length} review{reviews.length === 1 ? '' : 's'}
                </span>
              </CardContent>
            </Card>

            {reviews.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                No reviews yet — they appear here once a parent rates a
                completed lesson with you.
              </p>
            ) : (
              <div className='space-y-4'>
                {reviews.map((review) => (
                  <Card key={review.id}>
                    <CardHeader className='pb-2'>
                      <CardTitle className='flex flex-wrap items-center justify-between gap-2 text-base'>
                        <span>{review.reviewerName}</span>
                        <Stars value={review.stars} />
                      </CardTitle>
                    </CardHeader>
                    <CardContent className='pt-0'>
                      <p className='text-xs text-muted-foreground'>
                        {new Date(review.createdAt).toLocaleDateString()}
                      </p>
                      <p className='mt-2 leading-6 text-muted-foreground'>
                        {review.body || 'No written comment.'}
                      </p>
                      {review.reply && (
                        <div className='mt-3 rounded-lg border-s-2 border-brand/40 bg-tint-lilac/30 p-2.5'>
                          <p className='text-[0.65rem] font-semibold tracking-[0.12em] text-brand uppercase'>
                            Your reply
                          </p>
                          <p className='mt-0.5 text-sm text-muted-foreground'>
                            {review.reply.body}
                          </p>
                        </div>
                      )}
                      <ReplyBox
                        review={review}
                        onReplied={(updated) =>
                          setReviews((prev) =>
                            prev.map((r) => (r.id === updated.id ? updated : r))
                          )
                        }
                      />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </>
  )
}
