import { create } from 'zustand'
import { getCookie, setCookie } from '@/lib/cookies'

/**
 * "Student needs" — the reverse marketplace.
 *
 * A learner (or a parent on a learner's behalf) posts what they want to learn:
 * "I want a vocal teacher", "Grade 11 physics, mechanics", "Guitar for a
 * 10-year-old". Teachers read the board and *approach* the learner with a
 * price, an availability slot and a short note. The learner compares the
 * approaches, accepts one, the need closes as matched, and after the lesson the
 * learner leaves a review that lands on the teacher's profile.
 *
 * State lives in a cookie (like the lesson-request store) so the preview works
 * with no backend; every mutation is mirrored to `/api/needs` best-effort.
 */

export type NeedStatus = 'open' | 'matched' | 'closed'
export type NeedLevel = 'beginner' | 'intermediate' | 'advanced' | 'any'
export type NeedFormat = 'online' | 'in-person' | 'both'
export type OfferStatus = 'sent' | 'accepted' | 'declined' | 'withdrawn'

export type LearningNeed = {
  id: string
  title: string
  subject: string
  level: NeedLevel
  goal: string
  format: NeedFormat
  area: string
  /** Target budget per lesson in ETB. */
  budgetEtb: number
  frequency: string
  schedule: string
  learnerName: string
  learnerEmail: string
  /** Who needs the lessons — a parent posts for a child. */
  forName: string
  status: NeedStatus
  createdAt: string
  expiresAt: string
  matchedOfferId?: string
  matchedTeacherName?: string
  completedAt?: string
  reviewed?: boolean
  urgent?: boolean
  views: number
  /** Conversation opened when the request was matched. */
  threadId?: string
}

export type NeedOffer = {
  id: string
  needId: string
  teacherId: string
  teacherName: string
  teacherEmail: string
  rating: number
  priceEtb: number
  availability: string
  message: string
  format: NeedFormat
  status: OfferStatus
  createdAt: string
}

export type NeedReview = {
  id: string
  needId: string
  teacherId: string
  teacherName: string
  by: string
  stars: number
  text: string
  createdAt: string
  /** The teacher's public answer to the review. */
  reply?: string
  replyAt?: string
  /** Ops moderation: flagged reviews wait for a human decision. */
  flagged?: boolean
  /** Hidden reviews stay on the record but leave the public profile. */
  hidden?: boolean
}

/** Subjects a need can be posted under — wider than the directory list. */
export const needSubjects = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Psychology',
  'Guitar',
  'Vocal & singing',
  'Music theory',
  'Coding',
  'Language conversation',
  'Homework help',
  'Exam prep',
] as const

/** Subjects that a teacher of one subject can reasonably also cover. */
const SUBJECT_FAMILY: Record<string, string[]> = {
  'Vocal & singing': ['Guitar', 'Music theory', 'Vocal & singing'],
  'Music theory': ['Guitar', 'Music theory', 'Vocal & singing'],
  Guitar: ['Guitar', 'Music theory', 'Vocal & singing'],
  Coding: ['Coding', 'Mathematics', 'Physics'],
  'Language conversation': ['English', 'Language conversation'],
  English: ['English', 'Language conversation'],
  'Homework help': [
    'Homework help',
    'Mathematics',
    'English',
    'Physics',
    'Chemistry',
    'Biology',
  ],
  'Exam prep': [
    'Exam prep',
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'English',
  ],
}

/** True when a teacher who teaches `teacherSubject` suits a `needSubject`. */
export function subjectMatches(needSubject: string, teacherSubjects: string[]) {
  const family = SUBJECT_FAMILY[needSubject] ?? [needSubject]
  if (family.includes(needSubject)) {
    if (teacherSubjects.includes(needSubject)) return true
    if (teacherSubjects.some((subject) => family.includes(subject))) return true
  }
  return teacherSubjects.includes(needSubject)
}

const COOKIE_KEY = 'abqi_needs_v2'

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

function daysFromNow(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

/* ------------------------------------------------------------------ */
/* Seed data                                                          */
/* ------------------------------------------------------------------ */

const seedNeeds: LearningNeed[] = []

const seedOffers: NeedOffer[] = []

const seedReviews: NeedReview[] = []

/* ------------------------------------------------------------------ */
/* Persistence                                                        */
/* ------------------------------------------------------------------ */

type Persisted = {
  needs: LearningNeed[]
  offers: NeedOffer[]
  reviews: NeedReview[]
}

function load(): Persisted {
  const fallback: Persisted = {
    needs: seedNeeds,
    offers: seedOffers,
    reviews: seedReviews,
  }
  const cookie = getCookie(COOKIE_KEY)
  if (!cookie) return fallback
  try {
    const parsed = JSON.parse(cookie) as Partial<Persisted>
    const needs = Array.isArray(parsed.needs) ? parsed.needs : []
    const offers = Array.isArray(parsed.offers) ? parsed.offers : []
    const reviews = Array.isArray(parsed.reviews) ? parsed.reviews : []
    // Older cookies (or a cleared list) fall back to the seeds.
    if (needs.length === 0) return fallback
    return { needs, offers, reviews }
  } catch {
    return fallback
  }
}

function persist(state: Persisted) {
  try {
    // max-age is in SECONDS — 30 days.
    setCookie(COOKIE_KEY, JSON.stringify(state), 60 * 60 * 24 * 30)
  } catch {
    /* cookie unavailable — keep in-memory state only */
  }
}

/* ------------------------------------------------------------------ */
/* API mirror (best effort)                                           */
/* ------------------------------------------------------------------ */

function syncNeed(need: LearningNeed) {
  fetch('/api/needs', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(need),
  }).catch(() => {
    /* preview mode — cookie copy already persisted */
  })
}

function syncOffer(offer: NeedOffer) {
  fetch(`/api/needs/${encodeURIComponent(offer.needId)}/offers`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(offer),
  }).catch(() => {
    /* preview mode */
  })
}

function syncOfferStatus(offer: NeedOffer) {
  fetch(
    `/api/needs/${encodeURIComponent(offer.needId)}/offers/${encodeURIComponent(offer.id)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: offer.status }),
    }
  ).catch(() => {
    /* preview mode */
  })
}

function syncNeedStatus(need: LearningNeed) {
  fetch(`/api/needs/${encodeURIComponent(need.id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: need.status,
      matchedOfferId: need.matchedOfferId,
      matchedTeacherName: need.matchedTeacherName,
      completedAt: need.completedAt,
    }),
  }).catch(() => {
    /* preview mode */
  })
}

function syncReview(review: NeedReview) {
  fetch(`/api/needs/${encodeURIComponent(review.needId)}/reviews`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  }).catch(() => {
    /* preview mode */
  })
}

/* ------------------------------------------------------------------ */
/* Store                                                              */
/* ------------------------------------------------------------------ */

export type NewNeed = Omit<
  LearningNeed,
  'id' | 'status' | 'createdAt' | 'expiresAt' | 'views' | 'matchedOfferId'
>

export type NewOffer = Omit<NeedOffer, 'id' | 'status' | 'createdAt'>

type NeedsState = Persisted & {
  postNeed: (input: NewNeed) => LearningNeed
  updateNeed: (id: string, patch: Partial<LearningNeed>) => void
  closeNeed: (id: string) => void
  sendOffer: (input: NewOffer) => NeedOffer
  withdrawOffer: (offerId: string) => void
  acceptOffer: (offerId: string) => void
  declineOffer: (offerId: string) => void
  completeNeed: (needId: string) => void
  leaveReview: (input: Omit<NeedReview, 'id' | 'createdAt'>) => void
  replyToReview: (reviewId: string, reply: string) => void
  flagReview: (reviewId: string) => void
  toggleReviewHidden: (reviewId: string) => void
  reset: () => void
}

function snapshot() {
  const { needs, offers, reviews } = useNeedsStore.getState()
  persist({ needs, offers, reviews })
}

export const useNeedsStore = create<NeedsState>()((set, get) => {
  const initial = load()
  return {
    ...initial,

    postNeed: (input) => {
      const need: LearningNeed = {
        ...input,
        id: `need-${Date.now()}`,
        status: 'open',
        createdAt: new Date().toISOString(),
        expiresAt: daysFromNow(14),
        views: 0,
      }
      set({ needs: [need, ...get().needs] })
      snapshot()
      syncNeed(need)
      return need
    },

    updateNeed: (id, patch) => {
      set({
        needs: get().needs.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      })
      snapshot()
      const next = get().needs.find((n) => n.id === id)
      if (next) syncNeedStatus(next)
    },

    closeNeed: (id) => {
      const needs = get().needs.map((n) =>
        n.id === id ? { ...n, status: 'closed' as NeedStatus } : n
      )
      set({ needs })
      snapshot()
      const next = needs.find((n) => n.id === id)
      if (next) syncNeedStatus(next)
    },

    sendOffer: (input) => {
      const offer: NeedOffer = {
        ...input,
        id: `offer-${Date.now()}`,
        status: 'sent',
        createdAt: new Date().toISOString(),
      }
      set({ offers: [offer, ...get().offers] })
      snapshot()
      syncOffer(offer)
      return offer
    },

    withdrawOffer: (offerId) => {
      const offers = get().offers.map((o) =>
        o.id === offerId ? { ...o, status: 'withdrawn' as OfferStatus } : o
      )
      set({ offers })
      snapshot()
      const next = offers.find((o) => o.id === offerId)
      if (next) syncOfferStatus(next)
    },

    acceptOffer: (offerId) => {
      const { offers, needs } = get()
      const offer = offers.find((o) => o.id === offerId)
      if (!offer) return
      const nextOffers = offers.map((o) => {
        if (o.id === offerId) return { ...o, status: 'accepted' as OfferStatus }
        if (o.needId === offer.needId && o.status === 'sent')
          return { ...o, status: 'declined' as OfferStatus }
        return o
      })
      const nextNeeds = needs.map((n) =>
        n.id === offer.needId
          ? {
              ...n,
              status: 'matched' as NeedStatus,
              matchedOfferId: offer.id,
              matchedTeacherName: offer.teacherName,
            }
          : n
      )
      set({ offers: nextOffers, needs: nextNeeds })
      snapshot()
      nextOffers
        .filter((o) => o.needId === offer.needId)
        .forEach((o) => syncOfferStatus(o))
      const need = nextNeeds.find((n) => n.id === offer.needId)
      if (need) syncNeedStatus(need)
    },

    declineOffer: (offerId) => {
      const offers = get().offers.map((o) =>
        o.id === offerId ? { ...o, status: 'declined' as OfferStatus } : o
      )
      set({ offers })
      snapshot()
      const next = offers.find((o) => o.id === offerId)
      if (next) syncOfferStatus(next)
    },

    completeNeed: (needId) => {
      const needs = get().needs.map((n) =>
        n.id === needId
          ? {
              ...n,
              status: 'closed' as NeedStatus,
              completedAt: new Date().toISOString(),
            }
          : n
      )
      set({ needs })
      snapshot()
      const next = needs.find((n) => n.id === needId)
      if (next) syncNeedStatus(next)
    },

    leaveReview: (input) => {
      const review: NeedReview = {
        ...input,
        id: `review-${Date.now()}`,
        createdAt: new Date().toISOString(),
      }
      const needs = get().needs.map((n) =>
        n.id === input.needId ? { ...n, reviewed: true } : n
      )
      set({ reviews: [review, ...get().reviews], needs })
      snapshot()
      syncReview(review)
    },

    replyToReview: (reviewId, reply) => {
      const reviews = get().reviews.map((review) =>
        review.id === reviewId
          ? {
              ...review,
              reply: reply.trim(),
              replyAt: new Date().toISOString(),
            }
          : review
      )
      set({ reviews })
      snapshot()
    },

    flagReview: (reviewId) => {
      const reviews = get().reviews.map((review) =>
        review.id === reviewId
          ? { ...review, flagged: !review.flagged }
          : review
      )
      set({ reviews })
      snapshot()
    },

    toggleReviewHidden: (reviewId) => {
      const reviews = get().reviews.map((review) =>
        review.id === reviewId ? { ...review, hidden: !review.hidden } : review
      )
      set({ reviews })
      snapshot()
    },

    reset: () => {
      set({ needs: seedNeeds, offers: seedOffers, reviews: seedReviews })
      snapshot()
    },
  }
})

/** Offers for one need, newest first. */
export function offersFor(needId: string, offers: NeedOffer[]) {
  return offers.filter((offer) => offer.needId === needId)
}

/** Reviews written about one teacher (newest first). */
export function reviewsFor(teacherName: string, reviews: NeedReview[]) {
  return reviews.filter((review) => review.teacherName === teacherName)
}

/** Teacher ids/emails are not stored on the auth user — match by name. */
export function reviewsForTeacherId(teacherId: string, reviews: NeedReview[]) {
  return reviews.filter((review) => review.teacherId === teacherId)
}
