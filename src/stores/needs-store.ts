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

const COOKIE_KEY = 'abki_needs_v1'

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

function daysFromNow(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

/* ------------------------------------------------------------------ */
/* Seed data                                                          */
/* ------------------------------------------------------------------ */

const seedNeeds: LearningNeed[] = [
  {
    id: 'need-1',
    title: 'Vocal lessons for a beginner who freezes on stage',
    subject: 'Vocal & singing',
    level: 'beginner',
    goal: 'I sing in the church choir but my voice shakes the moment I have to lead. I want breathing technique, warm-ups and someone patient enough to correct me line by line.',
    format: 'both',
    area: 'Bole, Addis Ababa',
    budgetEtb: 450,
    frequency: 'Twice a week',
    schedule: 'Sunday mornings or weekday evenings after 5',
    learnerName: 'Hanna Tesfaye',
    learnerEmail: 'hanna.t@example.com',
    forName: 'Myself',
    status: 'open',
    createdAt: hoursAgo(2),
    expiresAt: daysFromNow(12),
    urgent: true,
    views: 34,
  },
  {
    id: 'need-2',
    title: 'Grade 8 maths — linear equations before the midterm',
    subject: 'Mathematics',
    level: 'intermediate',
    goal: 'Hana is stuck on linear equations and word problems. We need a teacher who can work through past papers and send a short worksheet after every lesson.',
    format: 'online',
    area: 'Approved area · online first',
    budgetEtb: 400,
    frequency: 'Once a week',
    schedule: 'Weekdays 4–6 PM',
    learnerName: 'Hana M.',
    learnerEmail: 'learner@abki.com',
    forName: 'Myself',
    status: 'open',
    createdAt: hoursAgo(5),
    expiresAt: daysFromNow(9),
    views: 21,
  },
  {
    id: 'need-3',
    title: 'Guitar for a 10-year-old — first chords, gentle pace',
    subject: 'Guitar',
    level: 'beginner',
    goal: 'Mimi has never held a guitar. She wants to play two songs for her school talent day, so we need short, fun lessons that keep her interested.',
    format: 'in-person',
    area: 'Kazanchis, Addis Ababa',
    budgetEtb: 380,
    frequency: 'Once a week',
    schedule: 'Saturday mornings',
    learnerName: 'Selam T.',
    learnerEmail: 'parent@abki.com',
    forName: 'Mimi (age 10)',
    status: 'open',
    createdAt: hoursAgo(9),
    expiresAt: daysFromNow(7),
    views: 18,
  },
  {
    id: 'need-4',
    title: 'English conversation — confidence for grade 11 oral exams',
    subject: 'English',
    level: 'intermediate',
    goal: 'I read English well but I freeze when I speak. Looking for conversation-heavy lessons with corrections and a summary after each session.',
    format: 'online',
    area: 'Approved area · online first',
    budgetEtb: 400,
    frequency: 'Twice a week',
    schedule: 'Weekday evenings 7–9 PM',
    learnerName: 'Hana M.',
    learnerEmail: 'learner@abki.com',
    forName: 'Myself',
    status: 'matched',
    createdAt: hoursAgo(96),
    expiresAt: daysFromNow(4),
    matchedOfferId: 'offer-4a',
    matchedTeacherName: 'Selamawit Girma',
    completedAt: hoursAgo(50),
    views: 27,
  },
  {
    id: 'need-5',
    title: 'Grade 11 physics — mechanics problems, weekly',
    subject: 'Physics',
    level: 'advanced',
    goal: 'Nahom needs mechanics (vectors, Newton’s laws, momentum) before the midterm. He prefers solving problems together rather than lectures.',
    format: 'online',
    area: 'Megenagna, Addis Ababa',
    budgetEtb: 450,
    frequency: 'Once a week',
    schedule: 'Tuesday or Thursday after 6 PM',
    learnerName: 'Nahom A.',
    learnerEmail: 'nahom.a@example.com',
    forName: 'Myself',
    status: 'open',
    createdAt: hoursAgo(14),
    expiresAt: daysFromNow(10),
    views: 16,
  },
  {
    id: 'need-6',
    title: 'Trigonometry crash course before the grade 10 exam',
    subject: 'Mathematics',
    level: 'intermediate',
    goal: 'Two weeks left. Sara needs sine and cosine rules, identities and past-paper timing drills — three sessions would do.',
    format: 'both',
    area: 'Sarbet, Addis Ababa',
    budgetEtb: 500,
    frequency: '3 sessions',
    schedule: 'Any day after 5 PM this week',
    learnerName: 'Sara Wolde',
    learnerEmail: 'sara.w@example.com',
    forName: 'Myself',
    status: 'open',
    createdAt: hoursAgo(20),
    expiresAt: daysFromNow(13),
    urgent: true,
    views: 41,
  },
  {
    id: 'need-7',
    title: 'Biology grade 9 — cells and genetics explanations',
    subject: 'Biology',
    level: 'beginner',
    goal: 'Miki understands the textbook but fails the diagrams. She wants lessons built around drawing and labelling, with quick quizzes at the end.',
    format: 'online',
    area: 'Gerji, Addis Ababa',
    budgetEtb: 350,
    frequency: 'Once a week',
    schedule: 'Wednesday 4–5 PM',
    learnerName: 'Miki Tesfaye',
    learnerEmail: 'miki.t@example.com',
    forName: 'Myself',
    status: 'open',
    createdAt: hoursAgo(30),
    expiresAt: daysFromNow(6),
    views: 12,
  },
  {
    id: 'need-8',
    title: 'Python basics — build a small school project',
    subject: 'Coding',
    level: 'beginner',
    goal: 'I want to build a simple grade tracker for my class. Total beginner, so start from variables and loops and end with something that runs.',
    format: 'online',
    area: 'Approved area · online first',
    budgetEtb: 420,
    frequency: 'Once a week',
    schedule: 'Saturday afternoons',
    learnerName: 'Bethel Yohannes',
    learnerEmail: 'bethel.y@example.com',
    forName: 'Myself',
    status: 'open',
    createdAt: hoursAgo(40),
    expiresAt: daysFromNow(11),
    views: 23,
  },
  {
    id: 'need-10',
    title: 'Grade 9 maths — weekly catch-up after school',
    subject: 'Mathematics',
    level: 'intermediate',
    goal: 'Selam’s daughter needs a steady weekly lesson for grade 9 maths. Fractions and word problems are the weak spots, and we want the worksheet marked before the next class.',
    format: 'online',
    area: 'Sarbet, Addis Ababa',
    budgetEtb: 450,
    frequency: 'Once a week',
    schedule: 'Tuesdays 6:30–7:30 PM',
    learnerName: 'Selam T.',
    learnerEmail: 'parent@abki.com',
    forName: 'Hana (age 14)',
    status: 'matched',
    createdAt: hoursAgo(120),
    expiresAt: daysFromNow(3),
    matchedOfferId: 'offer-10a',
    matchedTeacherName: 'Dawit Bekele',
    threadId: 'th-2',
    views: 19,
  },
  {
    id: 'need-9',
    title: 'Chemistry grade 12 — organic chemistry revision',
    subject: 'Chemistry',
    level: 'advanced',
    goal: 'Revision of reaction mechanisms before the entrance exam.',
    format: 'online',
    area: 'Piassa, Addis Ababa',
    budgetEtb: 480,
    frequency: 'Twice a week',
    schedule: 'Weekday mornings',
    learnerName: 'Abel Getachew',
    learnerEmail: 'abel.g@example.com',
    forName: 'Myself',
    status: 'closed',
    createdAt: hoursAgo(240),
    expiresAt: hoursAgo(20),
    matchedOfferId: 'offer-9a',
    matchedTeacherName: 'Ruth Hailu',
    completedAt: hoursAgo(60),
    reviewed: true,
    views: 52,
  },
]

const seedOffers: NeedOffer[] = [
  {
    id: 'offer-1a',
    needId: 'need-1',
    teacherId: 't11',
    teacherName: 'Meron Tadesse',
    teacherEmail: 'meron.t@example.com',
    rating: 4.9,
    priceEtb: 450,
    availability: 'Sundays 9–11 AM · online',
    message:
      'I coach choir singers every week — we would start with breathing and posture, then two warm-ups you can repeat alone. I record a short practice clip after each lesson.',
    format: 'online',
    status: 'sent',
    createdAt: hoursAgo(1),
  },
  {
    id: 'offer-1b',
    needId: 'need-1',
    teacherId: 't10',
    teacherName: 'Hanna Wolde',
    teacherEmail: 'hanna.w@example.com',
    rating: 4.7,
    priceEtb: 400,
    availability: 'Weekdays after 6 PM · in person in Bole',
    message:
      'Happy to come to you. We can work on stage nerves with small performances in front of one friendly listener, then build up.',
    format: 'in-person',
    status: 'sent',
    createdAt: hoursAgo(3),
  },
  {
    id: 'offer-2a',
    needId: 'need-2',
    teacherId: 't5',
    teacherName: 'Abel Kebede',
    teacherEmail: 'abel.k@example.com',
    rating: 4.8,
    priceEtb: 420,
    availability: 'Mon & Wed 4–5 PM · online',
    message:
      'I have the grade 8 past papers from the last four years. Every lesson ends with a worksheet and I mark it before the next one.',
    format: 'online',
    status: 'sent',
    createdAt: hoursAgo(4),
  },
  {
    id: 'offer-2b',
    needId: 'need-2',
    teacherId: 't7',
    teacherName: 'Samuel Desalegn',
    teacherEmail: 'samuel.d@example.com',
    rating: 4.9,
    priceEtb: 450,
    availability: 'Tue & Thu 5–6 PM · online',
    message:
      'Linear equations are my favourite topic. I teach the balance method with a visual, then we solve ten problems together until it clicks.',
    format: 'online',
    status: 'sent',
    createdAt: hoursAgo(2),
  },
  {
    id: 'offer-3a',
    needId: 'need-3',
    teacherId: 't3',
    teacherName: 'Yonas Tesfaye',
    teacherEmail: 'yonas.t@example.com',
    rating: 4.8,
    priceEtb: 380,
    availability: 'Saturdays 10–11 AM · Kazanchis',
    message:
      'I teach children from age 8 upwards. First month is three chords and a simple strumming pattern — she will play a song by week four.',
    format: 'in-person',
    status: 'sent',
    createdAt: hoursAgo(7),
  },
  {
    id: 'offer-4a',
    needId: 'need-4',
    teacherId: 't2',
    teacherName: 'Selamawit Girma',
    teacherEmail: 'selamawit.g@example.com',
    rating: 4.8,
    priceEtb: 400,
    availability: 'Mon & Thu 7–8 PM · online',
    message:
      'We will speak from minute one — no grammar drills before you feel comfortable. I send a voice note summary after each lesson so you can re-listen.',
    format: 'online',
    status: 'accepted',
    createdAt: hoursAgo(90),
  },
  {
    id: 'offer-4b',
    needId: 'need-4',
    teacherId: 't6',
    teacherName: 'Tigist Alemu',
    teacherEmail: 'tigist.a@example.com',
    rating: 4.6,
    priceEtb: 380,
    availability: 'Weekends · online',
    message:
      'Conversation practice with gentle corrections and oral-exam role plays.',
    format: 'online',
    status: 'declined',
    createdAt: hoursAgo(88),
  },
  {
    id: 'offer-5a',
    needId: 'need-5',
    teacherId: 't1',
    teacherName: 'Dawit Bekele',
    teacherEmail: 'teacher@abki.com',
    rating: 4.9,
    priceEtb: 450,
    availability: 'Tuesdays 6:30–7:30 PM · online',
    message:
      'Mechanics is where I spend most of my lessons. We will draw every free-body diagram together and finish with two past-paper questions per topic.',
    format: 'online',
    status: 'sent',
    createdAt: hoursAgo(6),
  },
  {
    id: 'offer-7a',
    needId: 'need-7',
    teacherId: 't4',
    teacherName: 'Ruth Hailu',
    teacherEmail: 'ruth.h@example.com',
    rating: 4.9,
    priceEtb: 350,
    availability: 'Wednesdays 4–5 PM · online',
    message:
      'Diagram-first biology: we draw, label and quiz. I send the diagrams as a printable sheet.',
    format: 'online',
    status: 'sent',
    createdAt: hoursAgo(11),
  },
  {
    id: 'offer-10a',
    needId: 'need-10',
    teacherId: 't1',
    teacherName: 'Dawit Bekele',
    teacherEmail: 'teacher@abki.com',
    rating: 4.9,
    priceEtb: 450,
    availability: 'Tuesdays 6:30–7:30 PM · online',
    message:
      'I teach grade 9 maths every week and always mark the worksheet before the next lesson. We start with fractions, then word problems with past-paper questions.',
    format: 'online',
    status: 'accepted',
    createdAt: hoursAgo(118),
  },
  {
    id: 'offer-9a',
    needId: 'need-9',
    teacherId: 't4',
    teacherName: 'Ruth Hailu',
    teacherEmail: 'ruth.h@example.com',
    rating: 4.9,
    priceEtb: 480,
    availability: 'Mon & Fri mornings · online',
    message: 'Mechanism maps and past-paper drills, twice a week.',
    format: 'online',
    status: 'accepted',
    createdAt: hoursAgo(230),
  },
]

const seedReviews: NeedReview[] = [
  {
    id: 'review-9a',
    needId: 'need-9',
    teacherId: 't4',
    teacherName: 'Ruth Hailu',
    by: 'Abel G.',
    stars: 5,
    text: 'She drew every mechanism with me until I could do it alone. The past-paper drills matched the exam almost exactly.',
    createdAt: hoursAgo(58),
  },
]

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
