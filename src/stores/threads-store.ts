import { create } from 'zustand'
import { getCookie, setCookie } from '@/lib/cookies'

/**
 * Conversations that open when a learning request gets matched.
 *
 * Every thread belongs to one matched need, one learner and one teacher. Both
 * sides read and write the same thread; the unread counter tells each side how
 * many messages arrived since they last opened it. Admins can read every thread
 * (support view) but never post as a participant.
 *
 * State is cookie-persisted like the rest of the preview, with best-effort
 * mirroring to `/api/threads`.
 */

export type ThreadRole = 'learner' | 'teacher'
export type MessageAuthor = ThreadRole | 'system'

export type ThreadMessage = {
  id: string
  from: MessageAuthor
  body: string
  at: string
}

export type Thread = {
  id: string
  needId: string
  needTitle: string
  subject: string
  learnerName: string
  learnerEmail: string
  teacherName: string
  teacherEmail: string
  priceEtb: number
  availability: string
  messages: ThreadMessage[]
  /** Unread counters, one per side. */
  unread: Record<ThreadRole, number>
  createdAt: string
}

export type NewThread = Omit<Thread, 'id' | 'messages' | 'unread' | 'createdAt'>

const COOKIE_KEY = 'abki_threads_v1'

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString()
}

const seedThreads: Thread[] = [
  {
    id: 'th-1',
    needId: 'need-4',
    needTitle: 'English conversation — confidence for grade 11 oral exams',
    subject: 'English',
    learnerName: 'Hana M.',
    learnerEmail: 'learner@abki.com',
    teacherName: 'Selamawit Girma',
    teacherEmail: 'selamawit.g@example.com',
    priceEtb: 400,
    availability: 'Mon & Thu 7–8 PM · online',
    createdAt: hoursAgo(50),
    unread: { learner: 1, teacher: 0 },
    messages: [
      {
        id: 'th-1-m1',
        from: 'system',
        body: 'Hana accepted Selamawit’s approach · ETB 400 per lesson · Mon & Thu 7–8 PM, online.',
        at: hoursAgo(50),
      },
      {
        id: 'th-1-m2',
        from: 'teacher',
        body: 'Welcome Hana! I read your request — we start speaking from minute one, no grammar drills first. Does Monday 7 PM work for our first lesson?',
        at: hoursAgo(49),
      },
      {
        id: 'th-1-m3',
        from: 'learner',
        body: 'Monday works. I am nervous about the oral exam in January, so I would like to practise the exam questions.',
        at: hoursAgo(48),
      },
      {
        id: 'th-1-m4',
        from: 'teacher',
        body: 'Perfect. Here is the class link for Monday: meet.google.com/abki-english-hana. I will send the oral-exam question sheet the night before.',
        at: hoursAgo(47),
      },
      {
        id: 'th-1-m5',
        from: 'system',
        body: 'Lesson marked as completed by Hana. You can review the teacher from the request page.',
        at: hoursAgo(46),
      },
      {
        id: 'th-1-m6',
        from: 'teacher',
        body: 'Great work in the lesson — your pronunciation is much clearer already. I left two voice notes in your documents for practice.',
        at: minutesAgo(35),
      },
    ],
  },
  {
    id: 'th-2',
    needId: 'need-10',
    needTitle: 'Grade 9 maths — weekly catch-up after school',
    subject: 'Mathematics',
    learnerName: 'Selam T.',
    learnerEmail: 'parent@abki.com',
    teacherName: 'Dawit Bekele',
    teacherEmail: 'teacher@abki.com',
    priceEtb: 450,
    availability: 'Tuesdays 6:30–7:30 PM · online',
    createdAt: hoursAgo(30),
    unread: { learner: 0, teacher: 2 },
    messages: [
      {
        id: 'th-2-m1',
        from: 'system',
        body: 'Selam accepted Dawit’s approach · ETB 450 per lesson · Tuesdays 6:30–7:30 PM, online.',
        at: hoursAgo(30),
      },
      {
        id: 'th-2-m2',
        from: 'teacher',
        body: 'Thank you Selam. Could you send a photo of Hana’s last maths test? I will build the first lesson around what she missed.',
        at: hoursAgo(29),
      },
      {
        id: 'th-2-m3',
        from: 'learner',
        body: 'Sent it through documents. She is weakest on fractions and word problems.',
        at: hoursAgo(6),
      },
      {
        id: 'th-2-m4',
        from: 'learner',
        body: 'Also — can we move this week’s lesson to Thursday? There is a school event on Tuesday.',
        at: minutesAgo(25),
      },
    ],
  },
  {
    id: 'th-3',
    needId: 'need-9',
    needTitle: 'Chemistry grade 12 — organic chemistry revision',
    subject: 'Chemistry',
    learnerName: 'Abel G.',
    learnerEmail: 'abel.g@example.com',
    teacherName: 'Ruth Hailu',
    teacherEmail: 'ruth.h@example.com',
    priceEtb: 480,
    availability: 'Mon & Fri mornings · online',
    createdAt: hoursAgo(200),
    unread: { learner: 0, teacher: 0 },
    messages: [
      {
        id: 'th-3-m1',
        from: 'system',
        body: 'Abel accepted Ruth’s approach · ETB 480 per lesson · Mon & Fri mornings, online.',
        at: hoursAgo(200),
      },
      {
        id: 'th-3-m2',
        from: 'teacher',
        body: 'Starting with reaction mechanisms on Monday. Bring your past papers.',
        at: hoursAgo(198),
      },
      {
        id: 'th-3-m3',
        from: 'learner',
        body: 'Thank you — the mechanism maps helped a lot in the exam.',
        at: hoursAgo(60),
      },
    ],
  },
]

function load(): Thread[] {
  const cookie = getCookie(COOKIE_KEY)
  if (!cookie) return seedThreads
  try {
    const parsed = JSON.parse(cookie) as Thread[]
    if (Array.isArray(parsed) && parsed.length > 0) return parsed
  } catch {
    /* fall through to seeds */
  }
  return seedThreads
}

function persist(threads: Thread[]) {
  try {
    setCookie(COOKIE_KEY, JSON.stringify(threads), 60 * 60 * 24 * 30)
  } catch {
    /* cookie unavailable — keep in-memory state */
  }
}

function syncMessage(thread: Thread, message: ThreadMessage) {
  fetch(
    `/api/threads/${encodeURIComponent(thread.needId ?? thread.id)}/messages`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ threadId: thread.id, message }),
    }
  ).catch(() => {
    /* preview mode */
  })
}

type ThreadsState = {
  threads: Thread[]
  /** Opens (or reuses) the thread for a matched need and returns it. */
  ensureThread: (input: NewThread) => Thread
  sendMessage: (threadId: string, from: ThreadRole, body: string) => void
  markRead: (threadId: string, side: ThreadRole) => void
  reset: () => void
}

export const useThreadsStore = create<ThreadsState>()((set, get) => ({
  threads: load(),

  ensureThread: (input) => {
    const existing = get().threads.find(
      (thread) =>
        thread.needId === input.needId &&
        thread.teacherEmail === input.teacherEmail
    )
    if (existing) return existing

    const thread: Thread = {
      ...input,
      id: `th-${Date.now()}`,
      createdAt: new Date().toISOString(),
      unread: { learner: 0, teacher: 0 },
      messages: [
        {
          id: `msg-${Date.now()}`,
          from: 'system',
          body: `${input.learnerName} accepted ${input.teacherName}’s approach · ETB ${input.priceEtb} per lesson · ${input.availability}.`,
          at: new Date().toISOString(),
        },
      ],
    }
    const threads = [thread, ...get().threads]
    set({ threads })
    persist(threads)
    return thread
  },

  sendMessage: (threadId, from, body) => {
    const trimmed = body.trim()
    if (!trimmed) return
    const other: ThreadRole = from === 'teacher' ? 'learner' : 'teacher'
    const message: ThreadMessage = {
      id: `msg-${Date.now()}`,
      from,
      body: trimmed,
      at: new Date().toISOString(),
    }
    const threads = get().threads.map((thread) =>
      thread.id === threadId
        ? {
            ...thread,
            messages: [...thread.messages, message],
            unread: {
              ...thread.unread,
              [other]: thread.unread[other] + 1,
            },
          }
        : thread
    )
    set({ threads })
    persist(threads)
    const thread = threads.find((item) => item.id === threadId)
    if (thread) syncMessage(thread, message)
  },

  markRead: (threadId, side) => {
    const threads = get().threads.map((thread) =>
      thread.id === threadId
        ? { ...thread, unread: { ...thread.unread, [side]: 0 } }
        : thread
    )
    set({ threads })
    persist(threads)
  },

  reset: () => {
    set({ threads: seedThreads })
    persist(seedThreads)
  },
}))

/* ------------------------------------------------------------------ */
/* Selectors                                                          */
/* ------------------------------------------------------------------ */

/** Threads a signed-in user may see: their own, or every thread for ops. */
export function threadsForUser(
  threads: Thread[],
  email: string | undefined,
  role: string | undefined
) {
  if (role === 'admin' || role === 'owner') return threads
  if (!email) return []
  if (role === 'teacher')
    return threads.filter((thread) => thread.teacherEmail === email)
  return threads.filter((thread) => thread.learnerEmail === email)
}

export function unreadFor(threads: Thread[], role: string | undefined) {
  if (role === 'teacher')
    return threads.reduce((sum, thread) => sum + thread.unread.teacher, 0)
  if (role === 'learner' || role === 'parent')
    return threads.reduce((sum, thread) => sum + thread.unread.learner, 0)
  return 0
}

export function lastMessage(thread: Thread) {
  return thread.messages[thread.messages.length - 1]
}

/** Newest activity first. */
export function sortThreads(threads: Thread[]) {
  return [...threads].sort((a, b) => {
    const aAt = lastMessage(a)?.at ?? a.createdAt
    const bAt = lastMessage(b)?.at ?? b.createdAt
    return new Date(bAt).getTime() - new Date(aAt).getTime()
  })
}

/** The side the signed-in user speaks as. */
export function sideForRole(role: string | undefined): ThreadRole {
  return role === 'teacher' ? 'teacher' : 'learner'
}
