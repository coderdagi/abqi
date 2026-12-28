import { create } from 'zustand'
import { getCookie, setCookie } from '@/lib/cookies'

/**
 * Peer support circles.
 *
 * Two rooms that never mix:
 * - `students` — learners (and parents on their behalf) ask each other for help:
 *   a tricky topic, a study buddy, a tip that worked. Answers can be accepted
 *   and marked helpful.
 * - `teachers` — teachers support each other: cover a lesson, find a mentor,
 *   share a resource, ask how someone else handles a hard class.
 *
 * Adults are never mixed into the students room and contact details are never
 * posted — the platform keeps conversations on-platform. Ops can read both
 * rooms, flag a post and hide it.
 */

export type SupportRoom = 'students' | 'teachers'

/** Which kinds belong to which room. The two rooms never share a kind. */
export const ROOM_KINDS: Record<SupportRoom, SupportKind[]> = {
  students: ['question', 'buddy', 'tip'],
  teachers: ['question', 'cover', 'mentor', 'resource'],
}
export type SupportKind =
  'question' | 'buddy' | 'tip' | 'cover' | 'mentor' | 'resource'
export type SupportStatus = 'open' | 'resolved' | 'closed'

export type SupportPost = {
  id: string
  room: SupportRoom
  kind: SupportKind
  title: string
  body: string
  subject: string
  stage: string
  /** Area / format for buddy and cover posts. */
  place?: string
  when?: string
  authorName: string
  authorEmail: string
  authorRole: string
  anonymous?: boolean
  status: SupportStatus
  acceptedReplyId?: string
  helpfulBy: string[]
  createdAt: string
  flagged?: boolean
  hidden?: boolean
  pinned?: boolean
}

export type SupportReply = {
  id: string
  postId: string
  body: string
  authorName: string
  authorEmail: string
  authorRole: string
  anonymous?: boolean
  helpfulBy: string[]
  hidden?: boolean
  createdAt: string
}

const COOKIE_KEY = 'abqi_support_v2'

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

/* ------------------------------------------------------------------ */
/* Seeds — students room                                              */
/* ------------------------------------------------------------------ */

const seedPosts: SupportPost[] = []

const seedReplies: SupportReply[] = []

/* ------------------------------------------------------------------ */
/* Persistence                                                        */
/* ------------------------------------------------------------------ */

type Persisted = { posts: SupportPost[]; replies: SupportReply[] }

function load(): Persisted {
  const fallback: Persisted = { posts: seedPosts, replies: seedReplies }
  const cookie = getCookie(COOKIE_KEY)
  if (!cookie) return fallback
  try {
    const parsed = JSON.parse(cookie) as Partial<Persisted>
    if (Array.isArray(parsed.posts) && parsed.posts.length > 0) {
      return {
        posts: parsed.posts,
        replies: Array.isArray(parsed.replies) ? parsed.replies : [],
      }
    }
  } catch {
    /* fall through to seeds */
  }
  return fallback
}

function persist(state: Persisted) {
  try {
    setCookie(COOKIE_KEY, JSON.stringify(state), 60 * 60 * 24 * 30)
  } catch {
    /* cookie unavailable — keep in-memory state */
  }
}

function syncPost(post: SupportPost) {
  fetch('/api/support', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(post),
  }).catch(() => {
    /* preview mode */
  })
}

function syncReply(reply: SupportReply) {
  fetch(`/api/support/${encodeURIComponent(reply.postId)}/replies`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reply),
  }).catch(() => {
    /* preview mode */
  })
}

function syncPostStatus(post: SupportPost) {
  fetch(`/api/support/${encodeURIComponent(post.id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: post.status,
      acceptedReplyId: post.acceptedReplyId ?? null,
      flagged: post.flagged,
      hidden: post.hidden,
    }),
  }).catch(() => {
    /* preview mode */
  })
}

/* ------------------------------------------------------------------ */
/* Store                                                              */
/* ------------------------------------------------------------------ */

export type NewSupportPost = Omit<
  SupportPost,
  'id' | 'status' | 'createdAt' | 'helpfulBy' | 'acceptedReplyId'
>

export type NewSupportReply = Omit<
  SupportReply,
  'id' | 'createdAt' | 'helpfulBy'
>

type SupportState = Persisted & {
  createPost: (input: NewSupportPost) => SupportPost
  addReply: (input: NewSupportReply) => SupportReply
  toggleHelpful: (postId: string, email: string) => void
  toggleReplyHelpful: (replyId: string, email: string) => void
  acceptReply: (postId: string, replyId: string) => void
  closePost: (postId: string) => void
  reopenPost: (postId: string) => void
  flagPost: (postId: string) => void
  togglePostHidden: (postId: string) => void
  toggleReplyHidden: (replyId: string) => void
  reset: () => void
}

function snapshot() {
  const { posts, replies } = useSupportStore.getState()
  persist({ posts, replies })
}

export const useSupportStore = create<SupportState>()((set, get) => ({
  ...load(),

  createPost: (input) => {
    // A kind that does not belong to the room is downgraded to a question, so
    // the two rooms can never mix (a cover request has no place among students).
    const kind = ROOM_KINDS[input.room].includes(input.kind)
      ? input.kind
      : 'question'
    const post: SupportPost = {
      ...input,
      kind,
      id: `sp-${Date.now()}`,
      status: 'open',
      helpfulBy: [],
      createdAt: new Date().toISOString(),
    }
    set({ posts: [post, ...get().posts] })
    snapshot()
    syncPost(post)
    return post
  },

  addReply: (input) => {
    const parent = get().posts.find((post) => post.id === input.postId)
    if (parent?.status === 'closed') {
      // Closed threads are read-only; the author can reopen from the thread.
      throw new Error('This thread is closed')
    }
    const reply: SupportReply = {
      ...input,
      id: `sr-${Date.now()}`,
      helpfulBy: [],
      createdAt: new Date().toISOString(),
    }
    set({ replies: [...get().replies, reply] })
    snapshot()
    syncReply(reply)
    return reply
  },

  toggleHelpful: (postId, email) => {
    const posts = get().posts.map((post) => {
      if (post.id !== postId) return post
      const has = post.helpfulBy.includes(email)
      return {
        ...post,
        helpfulBy: has
          ? post.helpfulBy.filter((item) => item !== email)
          : [...post.helpfulBy, email],
      }
    })
    set({ posts })
    snapshot()
  },

  toggleReplyHelpful: (replyId, email) => {
    const replies = get().replies.map((reply) => {
      if (reply.id !== replyId) return reply
      const has = reply.helpfulBy.includes(email)
      return {
        ...reply,
        helpfulBy: has
          ? reply.helpfulBy.filter((item) => item !== email)
          : [...reply.helpfulBy, email],
      }
    })
    set({ replies })
    snapshot()
  },

  acceptReply: (postId, replyId) => {
    const reply = get().replies.find((item) => item.id === replyId)
    // Only a visible answer on the same thread can be accepted.
    if (!reply || reply.postId !== postId || reply.hidden) return
    const posts = get().posts.map((post) =>
      post.id === postId
        ? {
            ...post,
            status: 'resolved' as SupportStatus,
            acceptedReplyId: replyId,
          }
        : post
    )
    set({ posts })
    snapshot()
    const next = posts.find((post) => post.id === postId)
    if (next) syncPostStatus(next)
  },

  closePost: (postId) => {
    const posts = get().posts.map((post) =>
      post.id === postId ? { ...post, status: 'closed' as SupportStatus } : post
    )
    set({ posts })
    snapshot()
    const next = posts.find((post) => post.id === postId)
    if (next) syncPostStatus(next)
  },

  reopenPost: (postId) => {
    const posts = get().posts.map((post) =>
      post.id === postId
        ? {
            ...post,
            status: 'open' as SupportStatus,
            acceptedReplyId: undefined,
          }
        : post
    )
    set({ posts })
    snapshot()
    const next = posts.find((post) => post.id === postId)
    if (next) syncPostStatus(next)
  },

  flagPost: (postId) => {
    const posts = get().posts.map((post) =>
      post.id === postId ? { ...post, flagged: !post.flagged } : post
    )
    set({ posts })
    snapshot()
    const next = posts.find((post) => post.id === postId)
    if (next) syncPostStatus(next)
  },

  togglePostHidden: (postId) => {
    const posts = get().posts.map((post) =>
      post.id === postId ? { ...post, hidden: !post.hidden } : post
    )
    set({ posts })
    snapshot()
    const next = posts.find((post) => post.id === postId)
    if (next) syncPostStatus(next)
  },

  toggleReplyHidden: (replyId) => {
    const replies = get().replies.map((reply) =>
      reply.id === replyId ? { ...reply, hidden: !reply.hidden } : reply
    )
    set({ replies })
    snapshot()
  },

  reset: () => {
    set({ posts: seedPosts, replies: seedReplies })
    persist({ posts: seedPosts, replies: seedReplies })
  },
}))

/* ------------------------------------------------------------------ */
/* Selectors                                                          */
/* ------------------------------------------------------------------ */

export function repliesFor(postId: string, replies: SupportReply[]) {
  return replies
    .filter((reply) => reply.postId === postId)
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    )
}

/** Community points: how many times other people marked your help useful. */
export function helpfulPoints(
  email: string,
  posts: SupportPost[],
  replies: SupportReply[]
) {
  const fromPosts = posts
    .filter((post) => post.authorEmail === email)
    .reduce(
      (sum, post) =>
        sum + post.helpfulBy.filter((mark) => mark !== email).length,
      0
    )
  const fromReplies = replies
    .filter((reply) => reply.authorEmail === email)
    .reduce(
      (sum, reply) =>
        sum + reply.helpfulBy.filter((mark) => mark !== email).length,
      0
    )
  return fromPosts + fromReplies
}
