import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Coins,
  GraduationCap,
  MapPin,
  MessageSquare,
  Send,
  Star,
  Users,
  Video,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useNeedsStore,
  type LearningNeed,
  type NeedOffer,
  type NeedReview,
} from '@/stores/needs-store'
import { useNotificationsStore } from '@/stores/notifications-store'
import { useThreadsStore } from '@/stores/threads-store'
import {
  CUSTOM_AREA_VALUE,
  emptyCustomAddress,
  resolveAreaSelection,
  validateCustomAddress,
  type CustomAddress,
} from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import type { Teacher } from '@/lib/teachers'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { AreaPicker } from '@/components/area-picker'
import {
  FORMAT_LABEL,
  LEVEL_LABEL,
  expiryLabel,
  initials,
  relativeTime,
  tintFor,
} from './lib'

export function Stars({
  value,
  className,
}: {
  value: number
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-sm font-medium',
        className
      )}
    >
      <Star className='size-3.5 fill-warning text-warning' />
      {value.toFixed(1)}
    </span>
  )
}

export function OfferStatusPill({ status }: { status: NeedOffer['status'] }) {
  const map = {
    sent: { label: 'Awaiting reply', className: 'bg-tint-butter text-warning' },
    accepted: { label: 'Accepted', className: 'bg-tint-mint text-success' },
    declined: {
      label: 'Not chosen',
      className: 'bg-muted text-muted-foreground',
    },
    withdrawn: {
      label: 'Withdrawn',
      className: 'bg-muted text-muted-foreground',
    },
  } as const
  const item = map[status]
  return (
    <Badge
      variant='outline'
      className={cn('border-transparent font-medium', item.className)}
    >
      {item.label}
    </Badge>
  )
}

export function NeedStatusPill({ need }: { need: LearningNeed }) {
  if (need.status === 'matched')
    return (
      <Badge
        variant='outline'
        className='border-transparent bg-tint-mint font-medium text-success'
      >
        Matched
      </Badge>
    )
  if (need.status === 'closed')
    return (
      <Badge
        variant='outline'
        className='bg-muted font-medium text-muted-foreground'
      >
        Closed
      </Badge>
    )
  return (
    <Badge
      variant='outline'
      className='border-transparent bg-tint-lilac font-medium text-brand'
    >
      Open
    </Badge>
  )
}

/** Level · format · area · budget, in one wrap-friendly row. */
export function NeedMeta({ need }: { need: LearningNeed }) {
  return (
    <div className='flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground'>
      <span className='inline-flex items-center gap-1.5'>
        <GraduationCap className='size-3.5' /> {LEVEL_LABEL[need.level]}
      </span>
      <span className='inline-flex items-center gap-1.5'>
        {need.format === 'online' ? (
          <Video className='size-3.5' />
        ) : (
          <MapPin className='size-3.5' />
        )}
        {FORMAT_LABEL[need.format]}
      </span>
      <span className='inline-flex items-center gap-1.5'>
        <MapPin className='size-3.5' /> {need.area}
      </span>
      <span className='inline-flex items-center gap-1.5'>
        <CalendarClock className='size-3.5' /> {need.frequency} ·{' '}
        {need.schedule}
      </span>
      <span className='inline-flex items-center gap-1.5 font-semibold text-foreground'>
        <Coins className='size-3.5' /> ETB {need.budgetEtb} / lesson
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Learner: my request card                                           */
/* ------------------------------------------------------------------ */

export function MyNeedCard({
  need,
  offers,
  onOpen,
  onReview,
}: {
  need: LearningNeed
  offers: NeedOffer[]
  onOpen: () => void
  onReview: () => void
}) {
  const sent = offers.filter((offer) => offer.status === 'sent')
  const accepted = offers.find((offer) => offer.status === 'accepted')
  const reviewDue =
    need.status !== 'open' && !need.reviewed && need.matchedTeacherName

  return (
    <article className='flex flex-col gap-3 rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft sm:p-5'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='min-w-0'>
          <div className='flex flex-wrap items-center gap-2'>
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-[0.7rem] font-semibold',
                tintFor(need.subject)
              )}
            >
              {need.subject}
            </span>
            <NeedStatusPill need={need} />
            {need.urgent && need.status === 'open' && (
              <span className='rounded-full bg-tint-blush px-2.5 py-1 text-[0.7rem] font-semibold text-destructive'>
                Urgent
              </span>
            )}
          </div>
          <h3 className='mt-2 font-display text-lg leading-snug font-semibold'>
            {need.title}
          </h3>
        </div>
        <span className='text-xs text-muted-foreground'>
          {relativeTime(need.createdAt)}
        </span>
      </div>

      <p className='line-clamp-2 text-sm leading-6 text-muted-foreground'>
        {need.goal}
      </p>
      <NeedMeta need={need} />

      <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3'>
        <span className='inline-flex items-center gap-1.5 text-sm text-muted-foreground'>
          <Users className='size-4' />
          {sent.length > 0
            ? `${sent.length} teacher${sent.length > 1 ? 's' : ''} approached you`
            : need.status === 'open'
              ? 'No approaches yet'
              : '—'}
        </span>
        <div className='flex flex-wrap gap-2'>
          {need.status === 'matched' && need.threadId && (
            <Button asChild size='sm' variant='outline' className='gap-1.5'>
              <Link to='/messages' search={{ thread: need.threadId }}>
                <MessageSquare className='size-4' /> Message
              </Link>
            </Button>
          )}
          {reviewDue && (
            <Button
              size='sm'
              variant='outline'
              onClick={onReview}
              className='gap-1.5'
            >
              <Star className='size-4' /> Leave a review
            </Button>
          )}
          <Button size='sm' onClick={onOpen} className='gap-1.5'>
            {accepted ? 'View match' : 'View approaches'}
            <ArrowRight className='size-4' />
          </Button>
        </div>
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Teacher: board card                                                */
/* ------------------------------------------------------------------ */

export function NeedBoardCard({
  need,
  offers,
  myOffer,
  relevant,
  onApproach,
}: {
  need: LearningNeed
  offers: NeedOffer[]
  myOffer?: NeedOffer
  relevant: boolean
  onApproach: () => void
}) {
  const sent = offers.filter((offer) => offer.status === 'sent')
  return (
    <article className='flex flex-col gap-3 rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft sm:p-5'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='flex min-w-0 items-start gap-3'>
          <span
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold',
              tintFor(need.learnerName)
            )}
            aria-hidden
          >
            {initials(need.learnerName)}
          </span>
          <div className='min-w-0'>
            <p className='truncate text-sm font-semibold'>{need.learnerName}</p>
            <p className='truncate text-xs text-muted-foreground'>
              {need.forName === 'Myself'
                ? 'Learning for themselves'
                : `For ${need.forName}`}{' '}
              · {need.area}
            </p>
          </div>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          {relevant && (
            <span className='inline-flex items-center gap-1 rounded-full bg-tint-mint px-2.5 py-1 text-[0.68rem] font-semibold text-success'>
              <BadgeCheck className='size-3.5' /> Your subject
            </span>
          )}
          {need.urgent && (
            <span className='rounded-full bg-tint-blush px-2.5 py-1 text-[0.68rem] font-semibold text-destructive'>
              Urgent
            </span>
          )}
        </div>
      </div>

      <div>
        <div className='flex flex-wrap items-center gap-2'>
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-[0.7rem] font-semibold',
              tintFor(need.subject)
            )}
          >
            {need.subject}
          </span>
          <span className='text-xs text-muted-foreground'>
            posted {relativeTime(need.createdAt)} ·{' '}
            {expiryLabel(need.expiresAt)}
          </span>
        </div>
        <h3 className='mt-2 font-display text-lg leading-snug font-semibold'>
          {need.title}
        </h3>
        <p className='mt-1 line-clamp-3 text-sm leading-6 text-muted-foreground'>
          {need.goal}
        </p>
      </div>

      <NeedMeta need={need} />

      <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3'>
        <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
          <MessageSquare className='size-3.5' />
          {sent.length} approach{sent.length === 1 ? '' : 'es'} · {need.views}{' '}
          views
        </span>
        {myOffer ? (
          <div className='flex items-center gap-2'>
            <OfferStatusPill status={myOffer.status} />
            <Button size='sm' variant='outline' onClick={onApproach}>
              View your approach
            </Button>
          </div>
        ) : (
          <Button size='sm' onClick={onApproach} className='gap-1.5'>
            <Send className='size-4' /> Approach learner
          </Button>
        )}
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Learner: offers received                                           */
/* ------------------------------------------------------------------ */

export function OffersDialog({
  need,
  open,
  onOpenChange,
  onReview,
}: {
  need: LearningNeed | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onReview: () => void
}) {
  const offers = useNeedsStore((s) => s.offers)
  const acceptOffer = useNeedsStore((s) => s.acceptOffer)
  const declineOffer = useNeedsStore((s) => s.declineOffer)
  const completeNeed = useNeedsStore((s) => s.completeNeed)
  const closeNeed = useNeedsStore((s) => s.closeNeed)
  const updateNeed = useNeedsStore((s) => s.updateNeed)
  const ensureThread = useThreadsStore((s) => s.ensureThread)
  const addNotification = useNotificationsStore((s) => s.addNotification)

  if (!need) return null
  const mine = offers.filter((offer) => offer.needId === need.id)
  const live = mine.filter((offer) => offer.status !== 'withdrawn')
  const accepted = mine.find((offer) => offer.status === 'accepted')

  function accept(offer: NeedOffer) {
    acceptOffer(offer.id)
    // A match opens the private thread both sides use from now on.
    const thread = ensureThread({
      needId: need!.id,
      needTitle: need!.title,
      subject: need!.subject,
      learnerName: need!.learnerName,
      learnerEmail: need!.learnerEmail,
      teacherName: offer.teacherName,
      teacherEmail: offer.teacherEmail,
      priceEtb: offer.priceEtb,
      availability: offer.availability,
    })
    updateNeed(need!.id, { threadId: thread.id })
    addNotification({
      title: `${offer.teacherName} is your teacher`,
      body: `You accepted their approach for “${need?.title}”. A private thread is open — confirm the first lesson there.`,
      kind: 'need',
      createdAt: new Date().toISOString(),
    })
    toast.success(`Matched with ${offer.teacherName} — first lesson next`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle className='font-display text-xl'>
            {need.title}
          </DialogTitle>
          <DialogDescription>
            {need.subject} · {LEVEL_LABEL[need.level]} · Posted{' '}
            {relativeTime(need.createdAt)}
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <div className='rounded-2xl border border-border/70 bg-muted/40 p-4'>
            <p className='text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase'>
              Your goal
            </p>
            <p className='mt-1.5 leading-6'>{need.goal}</p>
          </div>
          <NeedMeta need={need} />

          {accepted ? (
            <div className='space-y-3 rounded-2xl border border-success/30 bg-tint-mint/60 p-4'>
              <div className='flex items-center gap-2 font-semibold text-success'>
                <CheckCircle2 className='size-4' /> Matched with{' '}
                {accepted.teacherName}
              </div>
              <p className='text-sm text-foreground/80'>
                ETB {accepted.priceEtb} / lesson · {accepted.availability}. The
                teacher confirms your first slot and the class link appears in
                bookings.
              </p>
              <div className='flex flex-wrap gap-2'>
                <Button asChild size='sm' className='gap-1.5'>
                  <Link to='/messages' search={{ thread: need.threadId }}>
                    <MessageSquare className='size-4' /> Open conversation
                  </Link>
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    completeNeed(need.id)
                    toast.success(
                      'Marked as completed — you can leave a review now'
                    )
                  }}
                >
                  Mark lesson completed
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={onReview}
                  className='gap-1.5'
                >
                  <Star className='size-4' /> Review{' '}
                  {accepted.teacherName.split(' ')[0]}
                </Button>
              </div>
            </div>
          ) : (
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p className='text-sm font-semibold'>
                {live.length} approach{live.length === 1 ? '' : 'es'} received
              </p>
              <div className='flex items-center gap-2'>
                <span className='text-xs text-muted-foreground'>
                  Teachers reply fastest in the first 24h
                </span>
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => {
                    closeNeed(need.id)
                    toast.success(
                      'Request closed — teachers can no longer approach'
                    )
                    onOpenChange(false)
                  }}
                >
                  Close request
                </Button>
              </div>
            </div>
          )}

          <div className='space-y-3'>
            {mine.length === 0 && (
              <div className='rounded-2xl border border-dashed border-border p-6 text-center'>
                <p className='font-medium'>No approaches yet</p>
                <p className='mt-1 text-sm text-muted-foreground'>
                  Your request is live on the board — teachers who match it will
                  appear here.
                </p>
              </div>
            )}
            {mine.map((offer) => (
              <div
                key={offer.id}
                className='rounded-2xl border border-border/70 bg-card p-4 shadow-soft'
              >
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div className='flex items-start gap-3'>
                    <span
                      className={cn(
                        'grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold',
                        tintFor(offer.teacherName)
                      )}
                      aria-hidden
                    >
                      {initials(offer.teacherName)}
                    </span>
                    <div>
                      <p className='flex items-center gap-1.5 font-semibold'>
                        {offer.teacherName}
                        <BadgeCheck className='size-4 text-teal' />
                      </p>
                      <div className='mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                        <Stars value={offer.rating} />
                        <span>· {FORMAT_LABEL[offer.format]}</span>
                        <span>· ETB {offer.priceEtb} / lesson</span>
                      </div>
                    </div>
                  </div>
                  <OfferStatusPill status={offer.status} />
                </div>

                <p className='mt-3 rounded-xl bg-muted/50 p-3 text-sm leading-6'>
                  {offer.message}
                </p>
                <p className='mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
                  <Clock3 className='size-3.5' /> {offer.availability}
                </p>

                {offer.status === 'sent' && (
                  <div className='mt-3 flex flex-col gap-2 sm:flex-row'>
                    <Button
                      size='sm'
                      className='flex-1 gap-1.5'
                      onClick={() => accept(offer)}
                    >
                      <Check className='size-4' /> Choose{' '}
                      {offer.teacherName.split(' ')[0]}
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      className='flex-1 gap-1.5'
                      onClick={() => {
                        declineOffer(offer.id)
                        toast.success(
                          'Declined — the teacher has been notified'
                        )
                      }}
                    >
                      <X className='size-4' /> Not this one
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Teacher: approach form                                             */
/* ------------------------------------------------------------------ */

export function ApproachDialog({
  need,
  teacher,
  teacherEmail,
  open,
  onOpenChange,
}: {
  need: LearningNeed | null
  teacher: Teacher
  teacherEmail: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const offers = useNeedsStore((s) => s.offers)
  const sendOffer = useNeedsStore((s) => s.sendOffer)
  const withdrawOffer = useNeedsStore((s) => s.withdrawOffer)
  const addNotification = useNotificationsStore((s) => s.addNotification)

  const existing = need
    ? offers.find(
        (offer) =>
          offer.needId === need.id &&
          offer.teacherEmail === teacherEmail &&
          offer.status !== 'withdrawn'
      )
    : undefined

  const [price, setPrice] = useState(() =>
    String(need ? Math.min(need.budgetEtb, teacher.priceEtb) : teacher.priceEtb)
  )
  const [availability, setAvailability] = useState(
    teacher.freeTimes[0] ?? 'Weekday evenings'
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!need) return null
  const target = need

  function submit() {
    const priceEtb = Number(price)
    if (!Number.isFinite(priceEtb) || priceEtb <= 0)
      return setError('Enter the price per lesson in ETB.')
    if (message.trim().length < 20)
      return setError(
        'Write at least a sentence about how you would teach this.'
      )
    setError(null)
    sendOffer({
      needId: target.id,
      teacherId: teacher.id,
      teacherName: teacher.name,
      teacherEmail,
      rating: teacher.rating,
      priceEtb,
      availability,
      message: message.trim(),
      format: target.format === 'in-person' ? 'in-person' : 'online',
    })
    addNotification({
      title: `Approach sent to ${target.learnerName}`,
      body: `“${target.title}” · ETB ${priceEtb} / lesson · ${availability}`,
      kind: 'need',
      createdAt: new Date().toISOString(),
    })
    toast.success(
      `Approach sent to ${target.learnerName} — they usually reply within 24h`
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle className='font-display text-xl'>
            Approach this learner
          </DialogTitle>
          <DialogDescription>
            {need.learnerName} · {need.subject} · {need.area}
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <div className='rounded-2xl border border-border/70 bg-muted/40 p-4'>
            <p className='font-semibold'>{need.title}</p>
            <p className='mt-1 leading-6 text-muted-foreground'>{need.goal}</p>
            <div className='mt-2'>
              <NeedMeta need={need} />
            </div>
          </div>

          {existing ? (
            <div className='space-y-3 rounded-2xl border border-border/70 bg-card p-4'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <p className='font-semibold'>
                  You already approached this learner
                </p>
                <OfferStatusPill status={existing.status} />
              </div>
              <p className='rounded-xl bg-muted/50 p-3 leading-6'>
                {existing.message}
              </p>
              <p className='text-xs text-muted-foreground'>
                ETB {existing.priceEtb} / lesson · {existing.availability} ·{' '}
                {relativeTime(existing.createdAt)}
              </p>
              {existing.status === 'sent' && (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    withdrawOffer(existing.id)
                    toast.success('Approach withdrawn')
                    onOpenChange(false)
                  }}
                >
                  Withdraw approach
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label htmlFor='offer-price'>Price per lesson (ETB)</Label>
                  <Input
                    id='offer-price'
                    inputMode='numeric'
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                  />
                  <p className='text-xs text-muted-foreground'>
                    Their budget: ETB {need.budgetEtb}
                  </p>
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='offer-slot'>Your first available slot</Label>
                  <select
                    id='offer-slot'
                    value={availability}
                    onChange={(event) => setAvailability(event.target.value)}
                    className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
                  >
                    {teacher.freeTimes.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                    <option value='Flexible — send me two options'>
                      Flexible — send me two options
                    </option>
                  </select>
                </div>
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='offer-message'>How would you teach this?</Label>
                <Textarea
                  id='offer-message'
                  rows={4}
                  maxLength={400}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder='Two sentences on your plan, the materials you send, and what the first lesson looks like.'
                />
                <p className='text-xs text-muted-foreground'>
                  {message.length}/400
                </p>
              </div>

              {error && <p className='text-sm text-destructive'>{error}</p>}

              <DialogFooter className='gap-2 sm:gap-2'>
                <Button variant='outline' onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button onClick={submit} className='gap-1.5'>
                  <Send className='size-4' /> Send approach
                </Button>
              </DialogFooter>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Learner: review the matched teacher                                */
/* ------------------------------------------------------------------ */

export function ReviewDialog({
  need,
  open,
  onOpenChange,
}: {
  need: LearningNeed | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const leaveReview = useNeedsStore((s) => s.leaveReview)
  const offers = useNeedsStore((s) => s.offers)
  const addNotification = useNotificationsStore((s) => s.addNotification)
  const [stars, setStars] = useState(5)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!need) return null
  const target = need
  const offer = offers.find((item) => item.id === need.matchedOfferId)

  function submit() {
    if (text.trim().length < 12)
      return setError('Add a sentence so other learners know what to expect.')
    setError(null)
    leaveReview({
      needId: target.id,
      teacherId: offer?.teacherId ?? 'unknown',
      teacherName: target.matchedTeacherName ?? offer?.teacherName ?? 'Teacher',
      by: target.learnerName,
      stars,
      text: text.trim(),
    })
    addNotification({
      title: 'Review published',
      body: `Your ${stars}★ review of ${target.matchedTeacherName} is now on their profile.`,
      kind: 'need',
      createdAt: new Date().toISOString(),
    })
    toast.success('Review published — thank you!')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle className='font-display text-xl'>
            How was your lesson with {need.matchedTeacherName}?
          </DialogTitle>
          <DialogDescription>
            Reviews are published on the teacher’s profile and seen by parents
            choosing a teacher.
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <div
            className='flex items-center gap-1.5'
            role='radiogroup'
            aria-label='Rating'
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type='button'
                role='radio'
                aria-checked={stars === value}
                aria-label={`${value} star${value > 1 ? 's' : ''}`}
                onClick={() => setStars(value)}
                className='grid size-11 place-items-center rounded-2xl transition-colors hover:bg-muted'
              >
                <Star
                  className={cn(
                    'size-7',
                    value <= stars
                      ? 'fill-warning text-warning'
                      : 'text-muted-foreground/40'
                  )}
                />
              </button>
            ))}
            <span className='ms-1 text-sm font-semibold'>{stars}.0</span>
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='review-text'>What stood out?</Label>
            <Textarea
              id='review-text'
              rows={4}
              maxLength={300}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder='Was the teacher prepared? Did they explain clearly? What changed for you?'
            />
            <p className='text-xs text-muted-foreground'>{text.length}/300</p>
          </div>

          {error && <p className='text-sm text-destructive'>{error}</p>}

          <DialogFooter className='gap-2 sm:gap-2'>
            <Button variant='outline' onClick={() => onOpenChange(false)}>
              Later
            </Button>
            <Button onClick={submit}>Publish review</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Learner: post a need                                               */
/* ------------------------------------------------------------------ */

const POST_SCHEDULES = [
  'Weekday evenings after 5',
  'Weekday mornings',
  'Saturday mornings',
  'Sunday afternoons',
  'Flexible — contact me',
]

const POST_FREQUENCY = [
  'Once a week',
  'Twice a week',
  '3 sessions',
  'Every day',
  'Just one lesson',
]

export function PostNeedDialog({
  open,
  onOpenChange,
  defaultSubject,
  defaultName,
  email,
  subjects,
  areas,
  onPosted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultSubject?: string
  defaultName: string
  email: string
  subjects: readonly string[]
  areas: readonly string[]
  onPosted: (need: LearningNeed) => void
}) {
  const postNeed = useNeedsStore((s) => s.postNeed)
  const addNotification = useNotificationsStore((s) => s.addNotification)
  const [subject, setSubject] = useState(
    defaultSubject ?? subjects[0] ?? 'Mathematics'
  )
  const [title, setTitle] = useState('')
  const [level, setLevel] = useState<LearningNeed['level']>('beginner')
  const [format, setFormat] = useState<LearningNeed['format']>('both')
  const { t } = useI18n()
  const [area, setArea] = useState(areas[0] ?? 'Bole, Addis Ababa')
  const [customAddress, setCustomAddress] = useState<CustomAddress>({
    ...emptyCustomAddress,
  })
  const [budget, setBudget] = useState('400')
  const [frequency, setFrequency] = useState(POST_FREQUENCY[0])
  const [schedule, setSchedule] = useState(POST_SCHEDULES[0])
  const [goal, setGoal] = useState('')
  const [forName, setForName] = useState('Myself')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    if (goal.trim().length < 20)
      return setError(
        'Describe what you want to learn in at least one sentence.'
      )
    if (area === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(customAddress)
      if (issue) return setError(t(issue))
    }
    const budgetEtb = Number(budget)
    if (!Number.isFinite(budgetEtb) || budgetEtb <= 0)
      return setError('Set a budget per lesson in ETB.')
    setError(null)
    const need = postNeed({
      title:
        title.trim() ||
        `${subject} lessons — ${LEVEL_LABEL[level].toLowerCase()}`,
      subject,
      level,
      goal: goal.trim(),
      format,
      // Public board: only the sub-city + city label is posted.
      area: resolveAreaSelection(area, customAddress).area,
      budgetEtb,
      frequency,
      schedule,
      learnerName: defaultName,
      learnerEmail: email,
      forName,
      urgent: false,
    })
    addNotification({
      title: 'Your learning request is live',
      body: `“${need.title}” is on the board. Teachers who teach ${subject} can approach you.`,
      kind: 'need',
      createdAt: new Date().toISOString(),
    })
    toast.success(
      'Request posted — it is live on the board for teachers to approach'
    )
    onPosted(need)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[88svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle className='font-display text-xl'>
            What do you want to learn?
          </DialogTitle>
          <DialogDescription>
            Post it once. Teachers who teach it can approach you with a price, a
            slot and a plan — you choose. Check each profile's verification
            status before booking. Free to post.
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 text-sm'>
          <div className='space-y-1.5'>
            <Label htmlFor='need-goal'>Describe it in your own words</Label>
            <Textarea
              id='need-goal'
              rows={3}
              maxLength={500}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder='e.g. I want a vocal teacher — I sing in a choir and want to stop my voice shaking on stage.'
            />
            <p className='text-xs text-muted-foreground'>{goal.length}/500</p>
          </div>

          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='need-subject'>Subject or skill</Label>
              <select
                id='need-subject'
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {subjects.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='need-level'>Level</Label>
              <select
                id='need-level'
                value={level}
                onChange={(event) =>
                  setLevel(event.target.value as LearningNeed['level'])
                }
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {Object.entries(LEVEL_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='need-title'>Short title (optional)</Label>
              <Input
                id='need-title'
                value={title}
                maxLength={80}
                onChange={(event) => setTitle(event.target.value)}
                placeholder='Vocal lessons for a beginner'
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='need-for'>Who is this for?</Label>
              <Input
                id='need-for'
                value={forName}
                maxLength={40}
                onChange={(event) => setForName(event.target.value)}
                placeholder='Myself, or a child’s name'
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='need-format'>Format</Label>
              <select
                id='need-format'
                value={format}
                onChange={(event) =>
                  setFormat(event.target.value as LearningNeed['format'])
                }
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {Object.entries(FORMAT_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <AreaPicker
              label='Area'
              selection={area}
              onSelectionChange={setArea}
              custom={customAddress}
              onCustomChange={setCustomAddress}
              exactFields={false}
            />
            <div className='space-y-1.5'>
              <Label htmlFor='need-budget'>Budget per lesson (ETB)</Label>
              <Input
                id='need-budget'
                inputMode='numeric'
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='need-frequency'>How often</Label>
              <select
                id='need-frequency'
                value={frequency}
                onChange={(event) => setFrequency(event.target.value)}
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {POST_FREQUENCY.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className='space-y-1.5 sm:col-span-2'>
              <Label htmlFor='need-schedule'>When can you learn?</Label>
              <select
                id='need-schedule'
                value={schedule}
                onChange={(event) => setSchedule(event.target.value)}
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10'
              >
                {POST_SCHEDULES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <p className='text-sm text-destructive'>{error}</p>}

          <DialogFooter className='gap-2 sm:gap-2'>
            <Button variant='outline' onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={submit} className='gap-1.5'>
              <Send className='size-4' /> Post to the board
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Ops: moderate a request                                            */
/* ------------------------------------------------------------------ */

export function ModerateNeedDialog({
  need,
  open,
  onOpenChange,
}: {
  need: LearningNeed | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const offers = useNeedsStore((s) => s.offers)
  const closeNeed = useNeedsStore((s) => s.closeNeed)
  const updateNeed = useNeedsStore((s) => s.updateNeed)
  if (!need) return null
  const mine = offers.filter((offer) => offer.needId === need.id)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle className='font-display text-xl'>
            {need.title}
          </DialogTitle>
          <DialogDescription>
            {need.learnerName} · {need.learnerEmail} · posted{' '}
            {relativeTime(need.createdAt)}
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-4 text-sm'>
          <div className='flex flex-wrap items-center gap-2'>
            <NeedStatusPill need={need} />
            {need.urgent && (
              <Badge
                variant='outline'
                className='bg-tint-blush text-destructive'
              >
                Urgent
              </Badge>
            )}
            <Badge variant='outline'>{expiryLabel(need.expiresAt)}</Badge>
          </div>
          <p className='rounded-2xl border border-border/70 bg-muted/40 p-4 leading-6'>
            {need.goal}
          </p>
          <NeedMeta need={need} />

          <div>
            <p className='text-sm font-semibold'>Approaches ({mine.length})</p>
            <div className='mt-2 space-y-2'>
              {mine.length === 0 && (
                <p className='text-sm text-muted-foreground'>
                  No teacher has approached yet.
                </p>
              )}
              {mine.map((offer) => (
                <div
                  key={offer.id}
                  className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 p-3'
                >
                  <div className='min-w-0'>
                    <p className='font-medium'>{offer.teacherName}</p>
                    <p className='text-xs text-muted-foreground'>
                      ETB {offer.priceEtb} · {offer.availability}
                    </p>
                  </div>
                  <OfferStatusPill status={offer.status} />
                </div>
              ))}
            </div>
          </div>

          <div className='flex flex-col gap-2 border-t border-border/70 pt-3 sm:flex-row'>
            <Button
              variant='outline'
              className='flex-1'
              onClick={() => {
                updateNeed(need.id, { urgent: !need.urgent })
                toast.success(
                  need.urgent ? 'Urgent flag cleared' : 'Flagged as urgent'
                )
              }}
            >
              {need.urgent ? 'Clear urgent flag' : 'Flag as urgent'}
            </Button>
            <Button
              className='flex-1'
              onClick={() => {
                closeNeed(need.id)
                toast.success('Request closed — the learner has been notified')
                onOpenChange(false)
              }}
            >
              Close this request
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                        */
/* ------------------------------------------------------------------ */

export function NeedsEmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className='rounded-[1.75rem] border border-border/70 bg-card p-8 text-center shadow-soft'>
      <img
        src='/images/brand/empty-state.webp'
        alt=''
        aria-hidden
        className='mx-auto w-36 rounded-[1.5rem]'
      />
      <p className='mt-3 font-display text-lg font-semibold'>{title}</p>
      <p className='mx-auto mt-1 max-w-sm text-sm text-muted-foreground'>
        {description}
      </p>
      {action ? <div className='mt-4 flex justify-center'>{action}</div> : null}
    </div>
  )
}

/** Three-up metric strip used by every role's view. */
export function NeedsStats({
  items,
}: {
  items: { label: string; value: string; hint?: string }[]
}) {
  return (
    <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
      {items.map((item) => (
        <div
          key={item.label}
          className='rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft'
        >
          <p className='text-[0.68rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase'>
            {item.label}
          </p>
          <p className='mt-1 font-display text-2xl font-semibold tracking-tight'>
            {item.value}
          </p>
          {item.hint ? (
            <p className='mt-0.5 text-xs text-muted-foreground'>{item.hint}</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Review lifecycle: teacher reply + ops moderation                   */
/* ------------------------------------------------------------------ */

export function ReviewCard({
  review,
  mode,
}: {
  review: NeedReview
  mode: 'teacher' | 'ops'
}) {
  const replyToReview = useNeedsStore((s) => s.replyToReview)
  const flagReview = useNeedsStore((s) => s.flagReview)
  const addNotification = useNotificationsStore((s) => s.addNotification)
  const toggleReviewHidden = useNeedsStore((s) => s.toggleReviewHidden)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(review.reply ?? '')

  return (
    <article className='rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft'>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <p className='text-sm font-semibold'>{review.by}</p>
          <div className='mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
            <Stars value={review.stars} />
            <span>· {relativeTime(review.createdAt)}</span>
            <span>· about “{review.teacherName}”</span>
          </div>
        </div>
        <div className='flex flex-wrap items-center gap-1.5'>
          {review.hidden && (
            <Badge variant='outline' className='bg-muted text-muted-foreground'>
              Hidden
            </Badge>
          )}
          {review.flagged && (
            <Badge variant='outline' className='bg-tint-blush text-destructive'>
              Flagged
            </Badge>
          )}
          {review.reply && (
            <Badge variant='outline' className='bg-tint-mint text-success'>
              Replied
            </Badge>
          )}
        </div>
      </div>

      <p className='mt-2 text-sm leading-6'>{review.text}</p>

      {review.reply && (
        <div className='mt-3 rounded-xl border-s-2 border-brand/40 bg-muted/40 p-3'>
          <p className='text-[0.68rem] font-semibold tracking-[0.12em] text-brand uppercase'>
            Reply from {review.teacherName} ·{' '}
            {relativeTime(review.replyAt ?? review.createdAt)}
          </p>
          <p className='mt-1 text-sm leading-6'>{review.reply}</p>
        </div>
      )}

      {mode === 'teacher' && !review.reply && (
        <div className='mt-3 space-y-2'>
          {open ? (
            <>
              <Textarea
                rows={3}
                maxLength={280}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder='Reply publicly — thank the learner, explain what changed, or invite them back.'
                aria-label='Reply to review'
              />
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='sm'
                  onClick={() => {
                    if (draft.trim().length < 8) {
                      toast.error('Write a short reply first')
                      return
                    }
                    replyToReview(review.id, draft)
                    addNotification({
                      title: 'Your teacher replied to your review',
                      body: `${review.teacherName} answered the review you left after your lesson.`,
                      kind: 'need',
                      createdAt: new Date().toISOString(),
                    })
                    setOpen(false)
                    toast.success('Reply published on your profile')
                  }}
                >
                  Publish reply
                </Button>
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <Button size='sm' variant='outline' onClick={() => setOpen(true)}>
              Reply publicly
            </Button>
          )}
        </div>
      )}

      {mode === 'ops' && (
        <div className='mt-3 flex flex-wrap gap-2'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => {
              flagReview(review.id)
              toast.success(
                review.flagged ? 'Flag cleared' : 'Flagged for moderation'
              )
            }}
          >
            {review.flagged ? 'Clear flag' : 'Flag review'}
          </Button>
          <Button
            size='sm'
            variant='outline'
            onClick={() => {
              toggleReviewHidden(review.id)
              toast.success(
                review.hidden
                  ? 'Review restored to the profile'
                  : 'Review hidden from the profile'
              )
            }}
          >
            {review.hidden ? 'Restore review' : 'Hide from profile'}
          </Button>
        </div>
      )}
    </article>
  )
}
