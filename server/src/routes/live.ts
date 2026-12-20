import { Router } from 'express'
import { getDb, type Row } from '../db'
import { requireStaff } from '../auth'

/**
 * Live classes with embedded streams (YouTube, Jitsi, Twitch, mp4/webm…).
 * Teachers/admins schedule and start sessions; learners/parents watch them
 * embedded right inside the platform.
 */
const router = Router()

const STATUSES = ['scheduled', 'live', 'ended']

let seq = 0
function newId(): string {
  return `live-${Date.now().toString(36)}-${(seq++).toString(36)}`
}

function isSafeUrl(value: string): boolean {
  if (value.startsWith('/')) return true
  try {
    const u = new URL(value)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string') {
    const d = new Date(value)
    if (!Number.isNaN(d.getTime())) return d.toISOString()
  }
  return new Date().toISOString()
}

function mapSession(row: Row) {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject ?? undefined,
    teacherName: row.teacher_name,
    teacherEmail: row.teacher_email ?? undefined,
    streamUrl: row.stream_url,
    startsAt: iso(row.starts_at),
    status: row.status,
    description: row.description ?? undefined,
    createdAt: iso(row.created_at),
  }
}

async function audit(actor: string, action: string, target: string) {
  try {
    await getDb().query(
      'INSERT INTO audit_log (id, action, actor, target) VALUES ($1, $2, $3, $4)',
      [`audit-${Date.now()}-${seq++}`, action, actor, target],
    )
  } catch {
    /* best effort */
  }
}

/** GET /api/live — all sessions, soonest first. */
router.get('/', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM live_sessions ORDER BY starts_at ASC',
  )
  res.json(rows.map(mapSession))
})

/** POST /api/live — schedule a live class (teacher/admin). */
router.post('/', requireStaff, async (req, res) => {
  const b = req.body ?? {}
  const title = typeof b.title === 'string' ? b.title.trim() : ''
  const streamUrl = typeof b.streamUrl === 'string' ? b.streamUrl.trim() : ''
  if (!title) return res.status(400).json({ error: 'title is required' })
  if (!streamUrl || !isSafeUrl(streamUrl)) {
    return res.status(400).json({ error: 'streamUrl must be an http(s) URL or /path' })
  }
  const status = STATUSES.includes(b.status) ? b.status : 'scheduled'
  const startsAt =
    typeof b.startsAt === 'string' && !Number.isNaN(new Date(b.startsAt).getTime())
      ? new Date(b.startsAt).toISOString()
      : new Date().toISOString()
  const subject =
    typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : null
  const description =
    typeof b.description === 'string' && b.description.trim()
      ? b.description.trim()
      : null
  const teacherName =
    typeof b.teacherName === 'string' && b.teacherName.trim()
      ? b.teacherName.trim()
      : (req.user?.name ?? 'Teacher')
  const teacherEmail = req.user?.email ?? null

  const id = newId()
  const { rows } = await getDb().query(
    `INSERT INTO live_sessions
       (id, title, subject, teacher_name, teacher_email, stream_url, starts_at, status, description)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [id, title, subject, teacherName, teacherEmail, streamUrl, startsAt, status, description],
  )
  await audit(teacherEmail ?? 'demo@abki.com', 'live.create', `${id} (${title})`)
  res.status(201).json(mapSession(rows[0]))
})

/** PATCH /api/live/:id — update status (go live / end), details or link. */
router.patch('/:id', requireStaff, async (req, res) => {
  const b = req.body ?? {}
  const existing = await getDb().query('SELECT * FROM live_sessions WHERE id = $1', [
    req.params.id,
  ])
  const row = existing.rows[0]
  if (!row) return res.status(404).json({ error: 'Live session not found' })

  const updates: string[] = []
  const params: unknown[] = []
  const set = (column: string, value: unknown) => {
    params.push(value)
    updates.push(`${column} = $${params.length}`)
  }

  if (typeof b.title === 'string' && b.title.trim()) set('title', b.title.trim())
  if (typeof b.subject === 'string') set('subject', b.subject.trim() || null)
  if (typeof b.description === 'string') set('description', b.description.trim() || null)
  if (typeof b.status === 'string') {
    if (!STATUSES.includes(b.status)) {
      return res.status(400).json({ error: 'status must be scheduled|live|ended' })
    }
    set('status', b.status)
  }
  if (typeof b.streamUrl === 'string') {
    if (!isSafeUrl(b.streamUrl.trim())) {
      return res.status(400).json({ error: 'streamUrl must be an http(s) URL or /path' })
    }
    set('stream_url', b.streamUrl.trim())
  }
  if (typeof b.startsAt === 'string' && !Number.isNaN(new Date(b.startsAt).getTime())) {
    set('starts_at', new Date(b.startsAt).toISOString())
  }
  if (!updates.length) return res.json(mapSession(row))

  params.push(req.params.id)
  const { rows } = await getDb().query(
    `UPDATE live_sessions SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  )
  await audit(req.user?.email ?? 'demo@abki.com', 'live.update', `${req.params.id} → ${b.status ?? 'details'}`)
  res.json(mapSession(rows[0]))
})

/** DELETE /api/live/:id */
router.delete('/:id', requireStaff, async (req, res) => {
  const { rowCount } = await getDb().query('DELETE FROM live_sessions WHERE id = $1', [
    req.params.id,
  ])
  if (!rowCount) return res.status(404).json({ error: 'Live session not found' })
  await audit(req.user?.email ?? 'demo@abki.com', 'live.delete', String(req.params.id))
  res.json({ ok: true })
})

export default router
