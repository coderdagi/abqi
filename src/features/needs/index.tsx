import { useEffect, useMemo, useState } from 'react'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import {
  Bookmark,
  ChevronRight,
  Filter,
  Inbox,
  MapPin,
  Megaphone,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  UserRound,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  needSubjects,
  offersFor,
  subjectMatches,
  useNeedsStore,
  type LearningNeed,
} from '@/stores/needs-store'
import { useNotificationsStore } from '@/stores/notifications-store'
import { useTeachersStore } from '@/stores/teachers-store'
import { useThreadsStore } from '@/stores/threads-store'
import { areas } from '@/lib/db'
import type { Teacher } from '@/lib/teachers'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/dashboard/page-header'
import {
  ApproachDialog,
  ModerateNeedDialog,
  MyNeedCard,
  NeedBoardCard,
  NeedStatusPill,
  NeedsEmptyState,
  NeedsStats,
  OffersDialog,
  OfferStatusPill,
  PostNeedDialog,
  ReviewCard,
  ReviewDialog,
} from './components'
import {
  FORMAT_LABEL,
  LEVEL_LABEL,
  expiryLabel,
  initials,
  relativeTime,
  tintFor,
} from './lib'

type Role = 'learner' | 'teacher' | 'parent' | 'admin' | 'owner'

function useCurrentUser() {
  return useAuthStore((s) => s.auth.user)
}

/** Humanize the email local-part into a display name (e.g. hana.m -> Hana M). */
function displayName(email: string | undefined) {
  if (!email) return 'there'
  const local = email.split('@')[0].replace(/[._-]+/g, ' ')
  return local.replace(/\b\w/g, (char) => char.toUpperCase())
}

/** Used only until the real teacher directory (Supabase) has loaded. */
const FALLBACK_TEACHER: Teacher = {
  id: '',
  name: 'Teacher',
  subjects: [],
  grades: '',
  rating: 0,
  reviews: 0,
  priceEtb: 0,
  area: '',
  online: true,
  inPerson: true,
  verified: false,
  bio: '',
  freeTimes: [],
  headline: '',
  languages: [],
  experienceYears: null,
  qualifications: '',
  certifications: '',
  cvUrl: '',
  introVideoUrl: '',
}

/**
 * The signed-in teacher's directory profile, matched against the real
 * Supabase-backed directory. Demo accounts store only a short name
 * ("Dawit B."), so match on the first name.
 */
function useCurrentTeacher(email?: string) {
  const teachers = useTeachersStore((s) => s.teachers)
  return useMemo(() => {
    const name = displayName(email)
    const first = name.split(' ')[0]?.toLowerCase()
    return (
      teachers.find((teacher) =>
        teacher.name.toLowerCase().startsWith(first ?? '')
      ) ??
      teachers[0] ??
      FALLBACK_TEACHER
    )
  }, [email, teachers])
}

/** Offers carry the teacher's contact — the directory does not store emails. */
function teacherEmail(teacherName: string) {
  return `${teacherName.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`
}

/**
 * Preview magic: right after a learner posts a request, the teachers who teach
 * that subject send an approach — so the reverse marketplace can be felt end to
 * end without a second browser window. Server-side matching replaces this.
 */
function simulateApproaches(
  need: LearningNeed,
  notify: (title: string, body: string) => void,
  teachers: Teacher[]
) {
  if (teachers.length === 0) return
  const matches = teachers.filter((teacher) =>
    subjectMatches(need.subject, teacher.subjects)
  )
  const picks = (matches.length > 0 ? matches : teachers).slice(0, 2)

  picks.forEach((teacher, index) => {
    const email = teacherEmail(teacher.name)
    window.setTimeout(
      () => {
        const state = useNeedsStore.getState()
        const current = state.needs.find((item) => item.id === need.id)
        if (!current || current.status !== 'open') return
        const live = state.offers.filter(
          (offer) => offer.needId === need.id && offer.status !== 'withdrawn'
        )
        if (live.some((offer) => offer.teacherEmail === email)) return

        const price = Math.max(
          200,
          Math.round((need.budgetEtb + teacher.priceEtb) / 2 / 10) * 10
        )
        state.sendOffer({
          needId: need.id,
          teacherId: teacher.id,
          teacherName: teacher.name,
          teacherEmail: email,
          rating: teacher.rating,
          priceEtb: price,
          availability:
            teacher.freeTimes[0] ?? 'Flexible — send me two options',
          message: `I teach ${teacher.subjects.slice(0, 2).join(' and ')} — for “${need.title}” I would start with a short diagnostic, then plan ${need.frequency.toLowerCase()} sessions around ${need.schedule.toLowerCase()}. Materials and a summary follow every lesson.`,
          format: need.format === 'in-person' ? 'in-person' : 'online',
        })
        toast.success(`${teacher.name} approached you`, {
          description: `ETB ${price} / lesson · ${teacher.freeTimes[0] ?? 'flexible schedule'}`,
        })
        notify(
          `${teacher.name} approached your request`,
          `“${need.title}” · ETB ${price} / lesson. Open the request to compare approaches.`
        )
      },
      2200 + index * 1800
    )
  })
}

/* ------------------------------------------------------------------ */
/* Learner / parent view                                              */
/* ------------------------------------------------------------------ */

function LearnerView({
  email,
  needParam,
  subjectParam,
}: {
  email: string | undefined
  needParam?: string
  subjectParam?: string
}) {
  const needs = useNeedsStore((s) => s.needs)
  const offers = useNeedsStore((s) => s.offers)
  const addNotification = useNotificationsStore((s) => s.addNotification)
  const directoryTeachers = useTeachersStore((s) => s.teachers)
  const name = displayName(email)

  const [tab, setTab] = useState<'open' | 'matched' | 'closed'>('open')
  const [postOpen, setPostOpen] = useState(false)
  const [offersNeedId, setOffersNeedId] = useState<string | null>(
    needParam ?? null
  )
  const [reviewNeed, setReviewNeed] = useState<LearningNeed | null>(null)

  const mine = useMemo(
    () =>
      needs.filter(
        (need) => need.learnerEmail === (email ?? 'learner@abqi.com')
      ),
    [needs, email]
  )

  // /needs?need=need-2 (landing deep link) opens that request's approaches.
  const offersNeed = needs.find((need) => need.id === offersNeedId) ?? null

  const open = mine.filter((need) => need.status === 'open')
  const matched = mine.filter((need) => need.status === 'matched')
  const closed = mine.filter((need) => need.status === 'closed')
  const offersReceived = offers.filter(
    (offer) =>
      mine.some((need) => need.id === offer.needId) &&
      offer.status !== 'withdrawn'
  ).length
  const reviewDue = [...matched, ...closed].filter(
    (need) => !need.reviewed && need.matchedTeacherName
  ).length

  const list = tab === 'open' ? open : tab === 'matched' ? matched : closed

  return (
    <>
      <PageHeader
        art='learning'
        eyebrow='Learning requests'
        title='Tell the board what you want to learn'
        description='Post it once — “I want a vocal teacher”, “Grade 8 maths before the midterm”. Verified teachers who teach it approach you with a price, a slot and a plan. You compare and choose.'
        actions={
          <>
            <Button onClick={() => setPostOpen(true)} className='gap-1.5'>
              <Plus className='size-4' /> Post a request
            </Button>
            <span className='rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft'>
              Free to post
            </span>
          </>
        }
      />

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <NeedsStats
          items={[
            {
              label: 'Open requests',
              value: String(open.length),
              hint: 'Live on the board',
            },
            {
              label: 'Approaches',
              value: String(offersReceived),
              hint: 'Teachers interested',
            },
            {
              label: 'Matched',
              value: String(matched.length),
              hint: 'Teacher chosen',
            },
            {
              label: 'Reviews due',
              value: String(reviewDue),
              hint: reviewDue ? 'Rate your lesson' : 'All caught up',
            },
          ]}
        />

        {/* How it works — three compact steps */}
        <div className='grid gap-3 sm:grid-cols-3'>
          {[
            {
              icon: Megaphone,
              title: '1 · Post what you need',
              body: 'Subject, level, budget, area and the times you can learn.',
            },
            {
              icon: Inbox,
              title: '2 · Teachers approach you',
              body: 'Each approach carries a price, a first slot and their plan.',
            },
            {
              icon: Star,
              title: '3 · Choose, learn, review',
              body: 'Accept one teacher — then rate the lesson so others can choose well.',
            },
          ].map((step) => (
            <div
              key={step.title}
              className='flex items-start gap-3 rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft'
            >
              <span className='grid size-9 shrink-0 place-items-center rounded-full bg-tint-lilac text-brand'>
                <step.icon className='size-4' />
              </span>
              <div>
                <p className='text-sm font-semibold'>{step.title}</p>
                <p className='mt-0.5 text-xs leading-5 text-muted-foreground'>
                  {step.body}
                </p>
              </div>
            </div>
          ))}
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) =>
            setTab(value as 'open' | 'matched' | 'closed')
          }
        >
          <TabsList className='h-auto max-w-full justify-start'>
            <TabsTrigger value='open' className='gap-1.5'>
              Open
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {open.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value='matched' className='gap-1.5'>
              Matched
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {matched.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value='closed' className='gap-1.5'>
              Finished
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {closed.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value={tab} className='mt-4'>
            {list.length === 0 ? (
              <NeedsEmptyState
                title={
                  tab === 'open' ? 'No open requests yet' : 'Nothing here yet'
                }
                description={
                  tab === 'open'
                    ? 'Post what you want to learn — vocal lessons, maths revision, guitar for a child — and let teachers come to you.'
                    : 'Requests move here once a teacher is chosen and the lessons are done.'
                }
                action={
                  <Button onClick={() => setPostOpen(true)} className='gap-1.5'>
                    <Plus className='size-4' /> Post a request
                  </Button>
                }
              />
            ) : (
              <div className='grid gap-4 lg:grid-cols-2'>
                {list.map((need) => (
                  <MyNeedCard
                    key={need.id}
                    need={need}
                    offers={offersFor(need.id, offers)}
                    onOpen={() => setOffersNeedId(need.id)}
                    onReview={() => setReviewNeed(need)}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* What others are asking for — social proof + a peek at the board */}
        <section className='space-y-3'>
          <div className='flex flex-wrap items-end justify-between gap-2'>
            <div>
              <p className='inline-flex items-center gap-2 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase'>
                <Sparkles className='size-3.5 text-brand' /> Live on the board
              </p>
              <h2 className='mt-1 font-display text-xl font-semibold tracking-tight'>
                What others are learning right now
              </h2>
            </div>
            <span className='text-xs text-muted-foreground'>
              {needs.filter((need) => need.status === 'open').length} open
              requests
            </span>
          </div>
          <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
            {needs
              .filter((need) => need.status === 'open')
              .slice(0, 3)
              .map((need) => (
                <article
                  key={need.id}
                  className='rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft'
                >
                  <div className='flex items-center justify-between gap-2'>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
                        tintFor(need.subject)
                      )}
                    >
                      {need.subject}
                    </span>
                    <span className='text-[0.68rem] text-muted-foreground'>
                      {relativeTime(need.createdAt)}
                    </span>
                  </div>
                  <p className='mt-2 line-clamp-2 text-sm font-semibold'>
                    {need.title}
                  </p>
                  <p className='mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground'>
                    {need.goal}
                  </p>
                  <div className='mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-muted-foreground'>
                    <span className='inline-flex items-center gap-1'>
                      <MapPin className='size-3' /> {need.area}
                    </span>
                    <span className='inline-flex items-center gap-1'>
                      <Video className='size-3' /> {FORMAT_LABEL[need.format]}
                    </span>
                    <span className='font-semibold text-foreground'>
                      ETB {need.budgetEtb}
                    </span>
                  </div>
                </article>
              ))}
          </div>
        </section>
      </main>

      <PostNeedDialog
        open={postOpen}
        onOpenChange={setPostOpen}
        email={email ?? 'learner@abqi.com'}
        defaultSubject={
          subjectParam &&
          (needSubjects as readonly string[]).includes(subjectParam)
            ? subjectParam
            : undefined
        }
        defaultName={name}
        subjects={[...needSubjects]}
        areas={areas}
        onPosted={(need) => {
          setTab('open')
          simulateApproaches(
            need,
            (title, body) =>
              addNotification({
                title,
                body,
                kind: 'need',
                createdAt: new Date().toISOString(),
              }),
            directoryTeachers
          )
        }}
      />
      <OffersDialog
        need={offersNeed}
        open={Boolean(offersNeed)}
        onOpenChange={(value) => !value && setOffersNeedId(null)}
        onReview={() => {
          const target = offersNeed
          setOffersNeedId(null)
          setReviewNeed(target)
        }}
      />
      <ReviewDialog
        need={reviewNeed}
        open={Boolean(reviewNeed)}
        onOpenChange={(value) => !value && setReviewNeed(null)}
      />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Teacher view                                                       */
/* ------------------------------------------------------------------ */

function TeacherView({
  email,
  needParam,
  subjectParam,
}: {
  email: string | undefined
  needParam?: string
  subjectParam?: string
}) {
  const needs = useNeedsStore((s) => s.needs)
  const offers = useNeedsStore((s) => s.offers)
  const reviews = useNeedsStore((s) => s.reviews)
  const withdrawOffer = useNeedsStore((s) => s.withdrawOffer)
  const ensureThread = useThreadsStore((s) => s.ensureThread)
  const navigate = useNavigate()
  const teacher = useCurrentTeacher(email)
  const teacherEmail = email ?? 'teacher@abqi.com'

  const [tab, setTab] = useState<'board' | 'mine' | 'reviews'>('board')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState(() =>
    subjectParam && (needSubjects as readonly string[]).includes(subjectParam)
      ? subjectParam
      : 'all'
  )
  const [onlyMine, setOnlyMine] = useState(true)
  const [approachNeedId, setApproachNeedId] = useState<string | null>(
    needParam ?? null
  )

  // /needs?need=need-5 (landing deep link) opens the approach dialog.
  const approachNeed = needs.find((need) => need.id === approachNeedId) ?? null

  const board = useMemo(() => {
    const q = query.trim().toLowerCase()
    return needs
      .filter((need) => need.status === 'open')
      .filter((need) => {
        if (onlyMine && !subjectMatches(need.subject, teacher.subjects))
          return false
        if (subject !== 'all' && need.subject !== subject) return false
        if (
          q &&
          !need.title.toLowerCase().includes(q) &&
          !need.goal.toLowerCase().includes(q) &&
          !need.learnerName.toLowerCase().includes(q) &&
          !need.subject.toLowerCase().includes(q)
        )
          return false
        return true
      })
      .sort((a, b) => {
        const aMine = subjectMatches(a.subject, teacher.subjects) ? 0 : 1
        const bMine = subjectMatches(b.subject, teacher.subjects) ? 0 : 1
        if (aMine !== bMine) return aMine - bMine
        if (Boolean(a.urgent) !== Boolean(b.urgent)) return a.urgent ? -1 : 1
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
  }, [needs, query, subject, onlyMine, teacher.subjects])

  const myOffers = offers.filter((offer) => offer.teacherEmail === teacherEmail)
  const openMatching = needs.filter(
    (need) =>
      need.status === 'open' && subjectMatches(need.subject, teacher.subjects)
  )
  const wonOffers = myOffers.filter((offer) => offer.status === 'accepted')
  const myReviews = reviews
    .filter(
      (review) =>
        review.teacherId === teacher.id || review.teacherName === teacher.name
    )
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  const averageStars = myReviews.length
    ? (
        myReviews.reduce((sum, review) => sum + review.stars, 0) /
        myReviews.length
      ).toFixed(1)
    : teacher.rating.toFixed(1)

  /** Open (or create) the private thread for a matched request. */
  function openThread(offerId: string) {
    const offer = myOffers.find((item) => item.id === offerId)
    const need = needs.find((item) => item.id === offer?.needId)
    if (!offer || !need) return
    const thread = ensureThread({
      needId: need.id,
      needTitle: need.title,
      subject: need.subject,
      learnerName: need.learnerName,
      learnerEmail: need.learnerEmail,
      teacherName: offer.teacherName,
      teacherEmail: offer.teacherEmail,
      priceEtb: offer.priceEtb,
      availability: offer.availability,
    })
    navigate({ to: '/messages', search: { thread: thread.id } })
  }
  const repliedRate = myOffers.length
    ? Math.round((wonOffers.length / myOffers.length) * 100)
    : 0

  return (
    <>
      <PageHeader
        art='teaching'
        eyebrow='Student needs'
        title='Learners looking for a teacher like you'
        description='Learners post what they want to learn and their budget. Read the request, then approach with your price, first available slot and how you would teach it — no cold outreach.'
        actions={
          <span className='rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft'>
            {openMatching.length} match your subjects
          </span>
        }
      />

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <NeedsStats
          items={[
            {
              label: 'In your subjects',
              value: String(openMatching.length),
              hint: `${teacher.subjects.join(' · ')}`,
            },
            {
              label: 'Approaches sent',
              value: String(myOffers.length),
              hint: 'This month',
            },
            {
              label: 'Accepted',
              value: String(wonOffers.length),
              hint: 'New learners',
            },
            {
              label: 'Reply win rate',
              value: `${repliedRate}%`,
              hint: 'Accepted ÷ approaches',
            },
          ]}
        />

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as 'board' | 'mine')}
        >
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <TabsList className='h-auto justify-start'>
              <TabsTrigger value='board' className='gap-1.5'>
                Open board
                <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                  {board.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value='mine' className='gap-1.5'>
                My approaches
                <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                  {myOffers.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value='reviews' className='gap-1.5'>
                Reviews
                <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                  {myReviews.length}
                </span>
              </TabsTrigger>
            </TabsList>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='sm'
                variant={onlyMine ? 'default' : 'outline'}
                onClick={() => setOnlyMine((value) => !value)}
                className='gap-1.5'
                aria-pressed={onlyMine}
              >
                <Filter className='size-4' />
                {onlyMine ? 'Only my subjects' : 'All subjects'}
              </Button>
            </div>
          </div>

          <TabsContent value='board' className='mt-4 space-y-4'>
            <div className='flex flex-col gap-2 rounded-[1.5rem] border border-border/70 bg-card/80 p-3 shadow-soft backdrop-blur sm:flex-row'>
              <div className='relative flex-1'>
                <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder='Search requests, subjects or learners…'
                  className='ps-9'
                  aria-label='Search student needs'
                />
              </div>
              <select
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                aria-label='Filter by subject'
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm sm:h-10 sm:w-56'
              >
                <option value='all'>All subjects</option>
                {needSubjects.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            {board.length === 0 ? (
              <NeedsEmptyState
                title='No open requests match yet'
                description='Try “All subjects”, or check back later — new requests are posted every day.'
                action={
                  <Button variant='outline' onClick={() => setOnlyMine(false)}>
                    Show all subjects
                  </Button>
                }
              />
            ) : (
              <div className='grid gap-4 lg:grid-cols-2'>
                {board.map((need) => (
                  <NeedBoardCard
                    key={need.id}
                    need={need}
                    offers={offersFor(need.id, offers)}
                    myOffer={myOffers.find(
                      (offer) =>
                        offer.needId === need.id && offer.status !== 'withdrawn'
                    )}
                    relevant={subjectMatches(need.subject, teacher.subjects)}
                    onApproach={() => setApproachNeedId(need.id)}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value='mine' className='mt-4 space-y-3'>
            {myOffers.length === 0 ? (
              <NeedsEmptyState
                title='You have not approached anyone yet'
                description='Open the board, read a request and send your price with a plan. Learners usually reply within 24 hours.'
                action={
                  <Button onClick={() => setTab('board')} className='gap-1.5'>
                    Browse the board <ChevronRight className='size-4' />
                  </Button>
                }
              />
            ) : (
              <div className='space-y-3'>
                {myOffers.map((offer) => {
                  const need = needs.find((item) => item.id === offer.needId)
                  if (!need) return null
                  return (
                    <article
                      key={offer.id}
                      className='flex flex-col gap-3 rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between'
                    >
                      <div className='min-w-0'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
                              tintFor(need.subject)
                            )}
                          >
                            {need.subject}
                          </span>
                          <span className='text-xs text-muted-foreground'>
                            {relativeTime(offer.createdAt)}
                          </span>
                        </div>
                        <p className='mt-1.5 font-semibold'>{need.title}</p>
                        <p className='text-xs text-muted-foreground'>
                          {need.learnerName} · ETB {offer.priceEtb} / lesson ·{' '}
                          {offer.availability}
                        </p>
                      </div>
                      <div className='flex flex-wrap items-center gap-2'>
                        <OfferStatusPill status={offer.status} />
                        {offer.status === 'accepted' && (
                          <Button
                            size='sm'
                            className='gap-1.5'
                            onClick={() => openThread(offer.id)}
                          >
                            <MessageSquare className='size-4' /> Message learner
                          </Button>
                        )}
                        {offer.status === 'sent' && (
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => {
                              withdrawOffer(offer.id)
                              toast.success('Approach withdrawn')
                            }}
                          >
                            Withdraw
                          </Button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value='reviews' className='mt-4 space-y-3'>
            {myReviews.length === 0 ? (
              <NeedsEmptyState
                title='No reviews yet'
                description='Reviews arrive after a matched learner finishes a lesson. Reply publicly to build trust with the next parent.'
                action={
                  <Button onClick={() => setTab('board')} className='gap-1.5'>
                    Find a learner <ChevronRight className='size-4' />
                  </Button>
                }
              />
            ) : (
              <>
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-[1.35rem] border border-border/70 bg-tint-lilac/40 p-4'>
                  <p className='text-sm'>
                    <span className='font-display text-xl font-semibold'>
                      {averageStars}★
                    </span>{' '}
                    average from {myReviews.length} review
                    {myReviews.length === 1 ? '' : 's'} · replies appear on your
                    public profile
                  </p>
                  <Button asChild size='sm' variant='outline'>
                    <Link to='/teachers' search={{ teacher: teacher.id }}>
                      View public profile
                    </Link>
                  </Button>
                </div>
                {myReviews.map((review) => (
                  <ReviewCard key={review.id} review={review} mode='teacher' />
                ))}
              </>
            )}
          </TabsContent>
        </Tabs>

        <div className='flex flex-col gap-3 rounded-[1.5rem] border border-border/70 bg-tint-lilac/50 p-4 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex items-start gap-3'>
            <span className='grid size-9 shrink-0 place-items-center rounded-full bg-card text-brand'>
              <Bookmark className='size-4' />
            </span>
            <div>
              <p className='text-sm font-semibold'>
                Your subjects: {teacher.subjects.join(' · ')}
              </p>
              <p className='text-xs text-muted-foreground'>
                Requests are matched on these — update them in your profile to
                see more.
              </p>
            </div>
          </div>
          <span className='text-xs font-semibold text-brand'>
            Approach within 24h to win the learner
          </span>
        </div>
      </main>

      <ApproachDialog
        need={approachNeed}
        teacher={teacher}
        teacherEmail={teacherEmail}
        open={Boolean(approachNeed)}
        onOpenChange={(value) => !value && setApproachNeedId(null)}
      />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Ops view                                                           */
/* ------------------------------------------------------------------ */

function OpsView({
  needParam,
  subjectParam,
}: {
  needParam?: string
  subjectParam?: string
}) {
  const needs = useNeedsStore((s) => s.needs)
  const offers = useNeedsStore((s) => s.offers)
  const reviews = useNeedsStore((s) => s.reviews)

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | LearningNeed['status']>('all')
  const [subject, setSubject] = useState(() =>
    subjectParam && (needSubjects as readonly string[]).includes(subjectParam)
      ? subjectParam
      : 'all'
  )
  const [selectedId, setSelectedId] = useState<string | null>(needParam ?? null)
  const [tab, setTab] = useState<'requests' | 'reviews'>('requests')

  // /needs?need=need-1 (deep link) opens the moderation dialog.
  const selected = needs.find((need) => need.id === selectedId) ?? null

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return needs
      .filter((need) => status === 'all' || need.status === status)
      .filter((need) => subject === 'all' || need.subject === subject)
      .filter(
        (need) =>
          !q ||
          need.title.toLowerCase().includes(q) ||
          need.learnerName.toLowerCase().includes(q) ||
          need.learnerEmail.toLowerCase().includes(q) ||
          need.subject.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
  }, [needs, query, status, subject])

  const openCount = needs.filter((need) => need.status === 'open').length
  const matchedCount = needs.filter((need) => need.status === 'matched').length
  const approached = offers.filter(
    (offer) => offer.status !== 'withdrawn'
  ).length
  const matchRate = needs.length
    ? Math.round(
        ((matchedCount + needs.filter((n) => n.status === 'closed').length) /
          needs.length) *
          100
      )
    : 0

  return (
    <>
      <PageHeader
        art='operations'
        eyebrow='Requests board'
        title='Student needs across the marketplace'
        description='Every learning request, its approaches and the teachers who replied. Moderate expired or duplicate requests and watch how fast learners get matched.'
        actions={
          <span className='rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-sm text-muted-foreground shadow-soft'>
            {needs.length} requests · {reviews.length} reviews
          </span>
        }
      />

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <NeedsStats
          items={[
            {
              label: 'Open',
              value: String(openCount),
              hint: 'Waiting for approaches',
            },
            {
              label: 'Matched',
              value: String(matchedCount),
              hint: 'Teacher chosen',
            },
            {
              label: 'Approaches',
              value: String(approached),
              hint: 'Across all requests',
            },
            {
              label: 'Match rate',
              value: `${matchRate}%`,
              hint: 'Matched ÷ posted',
            },
          ]}
        />

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as 'requests' | 'reviews')}
        >
          <TabsList className='h-auto max-w-full justify-start'>
            <TabsTrigger value='requests' className='gap-1.5'>
              Requests
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {needs.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value='reviews' className='gap-1.5'>
              Reviews
              <span className='rounded-full bg-background/70 px-1.5 text-xs'>
                {reviews.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value='requests' className='mt-4 space-y-4'>
            <div className='flex flex-col gap-2 rounded-[1.5rem] border border-border/70 bg-card/80 p-3 shadow-soft backdrop-blur lg:flex-row'>
              <div className='relative flex-1'>
                <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder='Search by learner, email, subject or title…'
                  className='ps-9'
                  aria-label='Search requests'
                />
              </div>
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as typeof status)
                }
                aria-label='Filter by status'
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm lg:h-10 lg:w-44'
              >
                <option value='all'>All statuses</option>
                <option value='open'>Open</option>
                <option value='matched'>Matched</option>
                <option value='closed'>Closed</option>
              </select>
              <select
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                aria-label='Filter by subject'
                className='flex h-11 w-full rounded-xl border border-input bg-background px-3 text-sm lg:h-10 lg:w-52'
              >
                <option value='all'>All subjects</option>
                {needSubjects.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            {rows.length === 0 ? (
              <NeedsEmptyState
                title='No requests match'
                description='Clear the filters or widen the status to see the full board.'
                action={
                  <Button
                    variant='outline'
                    onClick={() => {
                      setQuery('')
                      setStatus('all')
                      setSubject('all')
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <div className='grid gap-3 lg:grid-cols-2'>
                {rows.map((need) => {
                  const count = offersFor(need.id, offers).filter(
                    (offer) => offer.status !== 'withdrawn'
                  ).length
                  return (
                    <article
                      key={need.id}
                      className='flex flex-col gap-3 rounded-[1.35rem] border border-border/70 bg-card p-4 shadow-soft'
                    >
                      <div className='flex items-start justify-between gap-2'>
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
                            <p className='truncate text-sm font-semibold'>
                              {need.learnerName}
                            </p>
                            <p className='truncate text-xs text-muted-foreground'>
                              {need.learnerEmail} · {need.forName}
                            </p>
                          </div>
                        </div>
                        <NeedStatusPill need={need} />
                      </div>

                      <div>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-[0.68rem] font-semibold',
                              tintFor(need.subject)
                            )}
                          >
                            {need.subject}
                          </span>
                          {need.urgent && (
                            <Badge
                              variant='outline'
                              className='bg-tint-blush text-destructive'
                            >
                              Urgent
                            </Badge>
                          )}
                          <span className='text-[0.68rem] text-muted-foreground'>
                            {expiryLabel(need.expiresAt)}
                          </span>
                        </div>
                        <p className='mt-1.5 line-clamp-2 text-sm font-semibold'>
                          {need.title}
                        </p>
                        <p className='mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground'>
                          {need.goal}
                        </p>
                      </div>

                      <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs'>
                        <span className='inline-flex items-center gap-3 text-muted-foreground'>
                          <span className='inline-flex items-center gap-1'>
                            <Send className='size-3.5' /> {count} approaches
                          </span>
                          <span className='inline-flex items-center gap-1'>
                            <UserRound className='size-3.5' />{' '}
                            {LEVEL_LABEL[need.level]}
                          </span>
                          <span className='inline-flex items-center gap-1 font-semibold text-foreground'>
                            ETB {need.budgetEtb}
                          </span>
                        </span>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => setSelectedId(need.id)}
                        >
                          Review
                        </Button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value='reviews' className='mt-4 space-y-3'>
            {reviews.length === 0 ? (
              <NeedsEmptyState
                title='No reviews on the board yet'
                description='Reviews appear after a matched learner finishes a lesson. Flag a review to hold it for a human decision, or hide one that breaks the rules.'
              />
            ) : (
              reviews
                .slice()
                .sort(
                  (a, b) =>
                    new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime()
                )
                .map((review) => (
                  <ReviewCard key={review.id} review={review} mode='ops' />
                ))
            )}
          </TabsContent>
        </Tabs>
      </main>

      <ModerateNeedDialog
        need={selected}
        open={Boolean(selected)}
        onOpenChange={(value) => !value && setSelectedId(null)}
      />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

export function NeedsPage() {
  const route = getRouteApi('/_authenticated/needs/')
  const { subject: subjectParam, need: needParam } = route.useSearch()
  const user = useCurrentUser()
  const role = (user?.role[0] ?? 'learner') as Role
  const email = user?.email
  const loadTeachers = useTeachersStore((s) => s.load)
  useEffect(() => {
    loadTeachers()
  }, [loadTeachers])

  if (role === 'teacher') {
    return (
      <TeacherView
        email={email}
        needParam={needParam}
        subjectParam={subjectParam}
      />
    )
  }

  if (role === 'admin' || role === 'owner') {
    return <OpsView needParam={needParam} subjectParam={subjectParam} />
  }

  return (
    <LearnerView
      email={email}
      needParam={needParam}
      subjectParam={subjectParam}
    />
  )
}
