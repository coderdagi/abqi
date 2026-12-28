import { useEffect, useState } from 'react'
import { MessageSquareQuote, Star } from 'lucide-react'
import { toast } from 'sonner'
import { fetchMyReceivedReviews, replyToReview, type Review } from '@/lib/reviews'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { useI18n } from '@/lib/i18n'
import { EmptyState, LoadingState } from '@/components/empty-state'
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
  const { t } = useI18n()
  const [draft, setDraft] = useState(review.reply?.body ?? '')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!draft.trim()) {
      toast.error(t('reviews.write_reply_first'))
      return
    }
    setSaving(true)
    const { reply, error } = await replyToReview(review.id, draft.trim())
    setSaving(false)
    if (error || !reply) {
      toast.error(error || t('reviews.reply_error'))
      return
    }
    toast.success(t('reviews.reply_published'))
    onReplied({ ...review, reply })
  }

  return (
    <div className='mt-3 space-y-2 border-t pt-3'>
      <p className='text-xs font-semibold tracking-wide text-muted-foreground uppercase'>
        {review.reply ? t('reviews.edit_reply') : t('reviews.reply_publicly')}
      </p>
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t('reviews.reply_ph')}
        rows={2}
      />
      <Button size='sm' onClick={submit} disabled={saving}>
        <MessageSquareQuote className='me-1 size-4' />
        {review.reply ? t('reviews.update_reply') : t('reviews.publish_reply')}
      </Button>
    </div>
  )
}

export function ReviewsPage() {
  const { t } = useI18n()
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
          {t('reviews.eyebrow')}
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          {t('reviews.title')}
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          {t('reviews.sub')}
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8'>
        {status === 'loading' && <LoadingState rows={3} />}

        {status === 'error' && (
          <EmptyState
            tone='error'
            title={t('reviews.load_error')}
            description={error ?? undefined}
            action={{ label: t('state.try_again'), onClick: load }}
            secondaryAction={{
              label: t('reviews.go_requests'),
              to: '/requests',
            }}
          />
        )}

        {status === 'ready' && (
          <>
            <Card>
              <CardContent className='flex flex-wrap items-center gap-4 p-5'>
                <Stars value={Math.round(average)} />
                <span className='text-lg font-semibold'>
                  {t('reviews.average', { value: average.toFixed(1) })}
                </span>
                <span className='text-sm text-muted-foreground'>
                  {reviews.length === 1
                    ? t('reviews.from_one')
                    : t('reviews.from_count', { count: reviews.length })}
                </span>
              </CardContent>
            </Card>

            {reviews.length === 0 ? (
              <EmptyState
                title={t('reviews.empty_title')}
                description={t('reviews.empty_next')}
                action={{ label: t('reviews.go_requests'), to: '/requests' }}
                secondaryAction={{
                  label: t('state.go_dashboard'),
                  to: '/dashboard',
                }}
              />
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
                        {review.body || t('reviews.no_comment')}
                      </p>
                      {review.reply && (
                        <div className='mt-3 rounded-lg border-s-2 border-brand/40 bg-tint-lilac/30 p-2.5'>
                          <p className='text-[0.65rem] font-semibold tracking-[0.12em] text-brand uppercase'>
                            {t('reviews.your_reply')}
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
