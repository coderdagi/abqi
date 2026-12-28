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

const COOKIE_KEY = 'abqi_threads_v2'

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString()
}

const seedThreads: Thread[] = []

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
