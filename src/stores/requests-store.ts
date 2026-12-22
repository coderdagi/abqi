import { create } from 'zustand'
import { getCookie, setCookie } from '@/lib/cookies'

export type RequestStatus = 'pending' | 'accepted' | 'declined'

export type LessonRequest = {
  id: string
  learnerName: string
  learnerEmail: string
  teacherName: string
  subject: string
  date: string // YYYY-MM-DD
  startTime: string // HH:MM
  endTime: string // HH:MM
  format: 'online' | 'in-person'
  note: string
  area: string
  priceEtb?: number
  status: RequestStatus
  mine?: boolean
  createdAt: string
}

const COOKIE_KEY = 'abqi_requests'

function hoursAgo(h: number) {
  return new Date(Date.now() - h * 60 * 60 * 1000).toISOString()
}

const seeds: LessonRequest[] = [
  {
    id: 'req-1',
    learnerName: 'Hana Mekonnen',
    learnerEmail: 'learner@abqi.com',
    teacherName: 'Dawit Tesfaye',
    subject: 'Mathematics · Grade 8',
    date: nextWeekday(2),
    startTime: '16:00',
    endTime: '17:00',
    format: 'online',
    note: 'Struggling with linear equations — needs exam prep help.',
    area: 'Bole, Addis Ababa',
    status: 'pending',
    createdAt: hoursAgo(3),
  },
  {
    id: 'req-2',
    learnerName: 'Mimi Alemu',
    learnerEmail: 'mimi@example.com',
    teacherName: 'Selamawit Girma',
    subject: 'English · Grade 6',
    date: nextWeekday(3),
    startTime: '18:00',
    endTime: '19:00',
    format: 'in-person',
    note: 'Reading comprehension and essay writing practice.',
    area: 'Piassa, Addis Ababa',
    status: 'pending',
    createdAt: hoursAgo(9),
  },
  {
    id: 'req-3',
    learnerName: 'Miki Tesfaye',
    learnerEmail: 'miki@example.com',
    teacherName: 'Yonas Kebede',
    subject: 'Guitar · Beginner',
    date: nextWeekday(4),
    startTime: '17:00',
    endTime: '18:00',
    format: 'online',
    note: 'Complete beginner — wants to learn open chords first.',
    area: 'Kazanchis, Addis Ababa',
    status: 'pending',
    createdAt: hoursAgo(20),
  },
  {
    id: 'req-4',
    learnerName: 'Sara Wolde',
    learnerEmail: 'sara@example.com',
    teacherName: 'Dawit Tesfaye',
    subject: 'Mathematics · Grade 10',
    date: nextWeekday(-3),
    startTime: '10:00',
    endTime: '11:00',
    format: 'online',
    note: 'Trigonometry review before the midterm.',
    area: 'Online',
    status: 'accepted',
    createdAt: hoursAgo(72),
  },
  {
    id: 'req-5',
    learnerName: 'Abel Getachew',
    learnerEmail: 'abel@example.com',
    teacherName: 'Yonas Kebede',
    subject: 'Homework help · Grade 7',
    date: nextWeekday(-5),
    startTime: '19:00',
    endTime: '19:30',
    format: 'online',
    note: 'Weekly homework support.',
    area: 'Online',
    status: 'declined',
    createdAt: hoursAgo(120),
  },
]

function nextWeekday(offset: number) {
  const d = new Date()
  d.setDate(d.getDate() + ((offset + 7) % 7 || 7))
  return d.toISOString().slice(0, 10)
}

function load(): LessonRequest[] {
  const cookie = getCookie(COOKIE_KEY)
  if (!cookie) return seeds
  try {
    const parsed: unknown = JSON.parse(cookie)
    if (Array.isArray(parsed) && parsed.length > 0) return parsed
    return seeds
  } catch {
    return seeds
  }
}

function persist(list: LessonRequest[]) {
  try {
    // max-age is in SECONDS — 30 days
    setCookie(COOKIE_KEY, JSON.stringify(list), 60 * 60 * 24 * 30)
  } catch {
    // cookie unavailable — keep in-memory state only
  }
}

type RequestsState = {
  requests: LessonRequest[]
  addRequest: (req: Omit<LessonRequest, 'id' | 'status' | 'createdAt'>) => void
  setStatus: (id: string, status: RequestStatus) => void
}

/** POST to the API — silently ignored when the backend is offline. */
function syncCreate(req: LessonRequest) {
  fetch('/api/requests', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      learnerName: req.learnerName,
      learnerEmail: req.learnerEmail,
      teacherName: req.teacherName,
      subject: req.subject,
      date: req.date,
      startTime: req.startTime,
      endTime: req.endTime,
      format: req.format,
      note: req.note,
      area: req.area,
      priceEtb: req.priceEtb,
    }),
  }).catch(() => {
    /* preview mode — cookie copy already persisted */
  })
}

/** PATCH a status change to the API — best effort. */
function syncStatus(id: string, status: RequestStatus) {
  fetch(`/api/requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  }).catch(() => {
    /* preview mode */
  })
}

export const useRequestsStore = create<RequestsState>()((set) => ({
  requests: load(),
  addRequest: (req) => {
    const next: LessonRequest = {
      ...req,
      id: `req-${Date.now()}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    }
    const list = [next, ...useRequestsStore.getState().requests]
    persist(list)
    set({ requests: list })
    syncCreate(next)
  },
  setStatus: (id, status) => {
    const list = useRequestsStore
      .getState()
      .requests.map((r) => (r.id === id ? { ...r, status } : r))
    persist(list)
    set({ requests: list })
    syncStatus(id, status)
  },
}))

/**
 * Hydrate from the API on first load (backend running → server rows win;
 * backend offline → cookie/seed state untouched). Called once from the
 * requests/teachers pages so the store itself stays test-friendly.
 */
let hydrated = false
export async function hydrateRequestsFromApi(): Promise<void> {
  if (hydrated) return
  hydrated = true
  try {
    const res = await fetch('/api/requests', { credentials: 'include' })
    if (!res.ok) return
    const rows = (await res.json()) as LessonRequest[]
    if (Array.isArray(rows) && rows.length > 0) {
      persist(rows)
      useRequestsStore.setState({ requests: rows })
    }
  } catch {
    /* offline — keep local state */
  }
}
