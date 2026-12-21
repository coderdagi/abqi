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

const COOKIE_KEY = 'abki_support_v1'

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

/* ------------------------------------------------------------------ */
/* Seeds — students room                                              */
/* ------------------------------------------------------------------ */

const seedPosts: SupportPost[] = [
  {
    id: 'sp-1',
    room: 'students',
    kind: 'question',
    title: 'How do you actually remember the sine and cosine rules?',
    body: 'I keep mixing up the sine rule and the cosine rule in the exam. Does anyone have a trick that stuck for them? I have my grade 10 maths midterm in two weeks.',
    subject: 'Mathematics',
    stage: 'Grade 10',
    authorName: 'Hana M.',
    authorEmail: 'learner@abki.com',
    authorRole: 'learner',
    status: 'resolved',
    acceptedReplyId: 'sr-2',
    helpfulBy: [
      'mimi.t@example.com',
      'sara.w@example.com',
      'nahom.a@example.com',
    ],
    createdAt: hoursAgo(30),
    pinned: true,
  },
  {
    id: 'sp-2',
    room: 'students',
    kind: 'question',
    title: 'Organic chemistry mechanisms — anyone else lost?',
    body: 'Our teacher moves fast through reaction mechanisms and I cannot see the pattern. How do you practise them so they stay in your head?',
    subject: 'Chemistry',
    stage: 'Grade 12',
    authorName: 'Nahom A.',
    authorEmail: 'nahom.a@example.com',
    authorRole: 'learner',
    status: 'open',
    helpfulBy: ['abel.g@example.com'],
    createdAt: hoursAgo(20),
  },
  {
    id: 'sp-3',
    room: 'students',
    kind: 'buddy',
    title: 'Study buddy for grade 8 maths — Tuesdays after school',
    body: 'I want to work through past papers with someone instead of alone. We could meet online for one hour, take turns solving and explain the hard ones to each other.',
    subject: 'Mathematics',
    stage: 'Grade 8',
    place: 'Online',
    when: 'Tuesdays 4–5 PM',
    authorName: 'Mimi T.',
    authorEmail: 'mimi.t@example.com',
    authorRole: 'learner',
    status: 'open',
    helpfulBy: [],
    createdAt: hoursAgo(9),
  },
  {
    id: 'sp-4',
    room: 'students',
    kind: 'tip',
    title: 'What fixed my English speaking nerves (oral exam)',
    body: 'Three things worked for me: record yourself for 60 seconds a day, read the same paragraph out loud three times at different speeds, and practise answers to the five questions you fear most. My teacher said the difference was obvious in two weeks.',
    subject: 'English',
    stage: 'Grade 11',
    authorName: 'Sara W.',
    authorEmail: 'sara.w@example.com',
    authorRole: 'learner',
    status: 'open',
    helpfulBy: [
      'learner@abki.com',
      'nahom.a@example.com',
      'mimi.t@example.com',
      'bethel.y@example.com',
    ],
    createdAt: hoursAgo(52),
  },
  {
    id: 'sp-5',
    room: 'students',
    kind: 'question',
    title: 'Physics: how do you draw free-body diagrams quickly?',
    body: 'In the test I spend too long on the diagrams and then rush the calculation. Any shortcuts that are still correct?',
    subject: 'Physics',
    stage: 'Grade 11',
    authorName: 'Bethel Y.',
    authorEmail: 'bethel.y@example.com',
    authorRole: 'learner',
    status: 'open',
    helpfulBy: [],
    createdAt: hoursAgo(4),
  },

  /* ---------------------------- teachers room --------------------------- */
  {
    id: 'sp-6',
    room: 'teachers',
    kind: 'cover',
    title: 'Cover needed: Thursday 6 PM physics (Bole)',
    body: 'I have a hospital appointment and cannot make Thursday. The lesson is grade 11 mechanics, in person in Bole, and the learner is mid-way through Newton’s laws. I will send my notes and the worksheet.',
    subject: 'Physics',
    stage: 'Grade 11',
    place: 'Bole, Addis Ababa',
    when: 'Thursday 6:00–7:00 PM',
    authorName: 'Dawit Bekele',
    authorEmail: 'teacher@abki.com',
    authorRole: 'teacher',
    status: 'open',
    helpfulBy: ['samuel.d@example.com'],
    createdAt: hoursAgo(6),
    pinned: true,
  },
  {
    id: 'sp-7',
    room: 'teachers',
    kind: 'mentor',
    title: 'Mentoring available: exam-prep pacing and past papers',
    body: 'I have prepared grade 12 students for the entrance exam for six years. If you are new to exam prep, I can share how I split the syllabus across 12 weeks and how I mark past papers without burning out.',
    subject: 'Mathematics',
    stage: 'Grades 9–12',
    authorName: 'Samuel Desalegn',
    authorEmail: 'samuel.d@example.com',
    authorRole: 'teacher',
    status: 'open',
    helpfulBy: [
      'teacher@abki.com',
      'tigist.a@example.com',
      'meron.t@example.com',
    ],
    createdAt: hoursAgo(26),
  },
  {
    id: 'sp-8',
    room: 'teachers',
    kind: 'resource',
    title: 'Free: my worksheet template + marking rubric',
    body: 'One-page worksheet (6 questions, increasing difficulty) plus a rubric I fill in while marking. It cut my prep time in half and parents love seeing the marks. Happy to share the format — reply and I will post it in materials.',
    subject: 'Mathematics',
    stage: 'Grades 6–10',
    authorName: 'Ruth Hailu',
    authorEmail: 'ruth.h@example.com',
    authorRole: 'teacher',
    status: 'open',
    helpfulBy: [
      'teacher@abki.com',
      'yonas.t@example.com',
      'hanna.w@example.com',
    ],
    createdAt: hoursAgo(48),
  },
  {
    id: 'sp-9',
    room: 'teachers',
    kind: 'question',
    title: 'Learner who never does the homework — how do you handle it?',
    body: 'I have a grade 9 learner who attends every lesson but never touches the worksheet. Calls with the parent help for a week and then it slips. What has actually worked for you?',
    subject: 'Homework help',
    stage: 'Grade 9',
    authorName: 'Tigist Alemu',
    authorEmail: 'tigist.a@example.com',
    authorRole: 'teacher',
    status: 'resolved',
    acceptedReplyId: 'sr-9',
    helpfulBy: ['ruth.h@example.com', 'samuel.d@example.com'],
    createdAt: hoursAgo(70),
  },
  {
    id: 'sp-10',
    room: 'teachers',
    kind: 'cover',
    title: 'Looking for a vocal coach to co-teach a choir workshop',
    body: 'I am running a Saturday choir workshop for 14 learners and would like a vocal coach beside me for the breathing and warm-up block. Two hours, paid at your normal rate.',
    subject: 'Vocal & singing',
    stage: 'All ages',
    place: 'Kazanchis, Addis Ababa',
    when: 'Saturday 10 AM–12 PM',
    authorName: 'Hanna Wolde',
    authorEmail: 'hanna.w@example.com',
    authorRole: 'teacher',
    status: 'open',
    helpfulBy: [],
    createdAt: hoursAgo(12),
  },
]

const seedReplies: SupportReply[] = [
  {
    id: 'sr-1',
    postId: 'sp-1',
    body: 'My trick: sine rule has two sides and an angle that is NOT between them; cosine rule is for the side across a known angle. If the triangle gives you the angle between two sides, cosine.',
    authorName: 'Mimi T.',
    authorEmail: 'mimi.t@example.com',
    authorRole: 'learner',
    helpfulBy: ['learner@abki.com', 'sara.w@example.com'],
    createdAt: hoursAgo(28),
  },
  {
    id: 'sr-2',
    postId: 'sp-1',
    body: 'Write both formulas on one card and stick it where you do homework. Then do five “which rule?” questions where you only choose the rule — no calculating. After a week the choice is automatic.',
    authorName: 'Nahom A.',
    authorEmail: 'nahom.a@example.com',
    authorRole: 'learner',
    helpfulBy: [
      'learner@abki.com',
      'mimi.t@example.com',
      'bethel.y@example.com',
    ],
    createdAt: hoursAgo(26),
  },
  {
    id: 'sr-3',
    postId: 'sp-1',
    body: 'Also ask your teacher for the two past questions that always appear — the shape repeats every year.',
    authorName: 'Sara W.',
    authorEmail: 'sara.w@example.com',
    authorRole: 'learner',
    helpfulBy: [],
    createdAt: hoursAgo(22),
  },
  {
    id: 'sr-4',
    postId: 'sp-4',
    body: 'The recording tip is the one that worked for me too. I listen back the next morning and hear exactly where I rushed.',
    authorName: 'Bethel Y.',
    authorEmail: 'bethel.y@example.com',
    authorRole: 'learner',
    helpfulBy: ['sara.w@example.com'],
    createdAt: hoursAgo(40),
  },
  {
    id: 'sr-5',
    postId: 'sp-3',
    body: 'I am in grade 8 too and Tuesdays work for me. I can bring the 2024 past paper.',
    authorName: 'Bethel Y.',
    authorEmail: 'bethel.y@example.com',
    authorRole: 'learner',
    helpfulBy: [],
    createdAt: hoursAgo(5),
  },
  {
    id: 'sr-6',
    postId: 'sp-6',
    body: 'I can cover Thursday. I teach mechanics every week and Bole is on my way — send the notes tonight and I will run the same worksheet.',
    authorName: 'Samuel Desalegn',
    authorEmail: 'samuel.d@example.com',
    authorRole: 'teacher',
    helpfulBy: ['teacher@abki.com'],
    createdAt: hoursAgo(4),
  },
  {
    id: 'sr-7',
    postId: 'sp-7',
    body: 'I would love the 12-week plan. I have three entrance-exam learners and I am improvising the pacing.',
    authorName: 'Tigist Alemu',
    authorEmail: 'tigist.a@example.com',
    authorRole: 'teacher',
    helpfulBy: ['samuel.d@example.com'],
    createdAt: hoursAgo(20),
  },
  {
    id: 'sr-8',
    postId: 'sp-8',
    body: 'Yes please — I would use this for guitar theory as well. Could you drop it in materials and tag it “worksheet”?',
    authorName: 'Yonas Tesfaye',
    authorEmail: 'yonas.t@example.com',
    authorRole: 'teacher',
    helpfulBy: ['ruth.h@example.com'],
    createdAt: hoursAgo(30),
  },
  {
    id: 'sr-9',
    postId: 'sp-9',
    body: 'What worked for me: make the homework the first five minutes of the next lesson, in front of me. Once they know it will be checked face to face, the work appears. I also send the worksheet as a photo the same evening — no printing excuse.',
    authorName: 'Ruth Hailu',
    authorEmail: 'ruth.h@example.com',
    authorRole: 'teacher',
    helpfulBy: [
      'tigist.a@example.com',
      'samuel.d@example.com',
      'meron.t@example.com',
    ],
    createdAt: hoursAgo(64),
  },
  {
    id: 'sr-10',
    postId: 'sp-10',
    body: 'I can take the warm-up block — breathing, range and a simple harmony round for the group.',
    authorName: 'Meron Tadesse',
    authorEmail: 'meron.t@example.com',
    authorRole: 'teacher',
    helpfulBy: ['hanna.w@example.com'],
    createdAt: hoursAgo(8),
  },
]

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
