import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Request } from 'express'
import { getDb, type Row } from '../db'
import { requireRoles } from '../auth'
import { rateLimit } from '../rate-limit'

/**
 * Bookings against the real database:
 *   GET  /api/bookings   bookings visible to the signed-in user
 *   POST /api/bookings   learner/parent creates a booking request
 *
 * Visibility: learners/parents see their own bookings (including bookings
 * for their children), teachers see bookings addressed to them, admin/owner
 * see all. Price is always taken from the teacher row, never the client.
 * Status transitions and payment receipts live in routes/writes.ts.
 */
const router = Router()

function mapBooking(b: Row) {
  return {
    id: b.id,
    learnerId: b.learner_id ?? null,
    childId: b.child_id ?? null,
    teacherId: b.teacher_id ?? null,
    subject: b.subject,
    teacher: b.teacher,
    date: b.booking_date,
    time: b.booking_time ?? null,
    format: b.format,
    area: b.area ?? null,
    priceEtb: b.price_etb,
    status: b.status,
    note: b.note ?? null,
    rejectReason: b.reject_reason ?? null,
    createdAt: b.created_at ?? null,
  }
}

/** Session → users row (tokens issued before ids existed fall back to email). */
async function currentUser(req: Request): Promise<Row | undefined> {
  if (!req.user) return undefined
  const { rows } = req.user.id
    ? await getDb().query('SELECT * FROM users WHERE id = $1 LIMIT 1', [req.user.id])
    : await getDb().query('SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1', [
        req.user.email,
      ])
  return rows[0]
}

function pageParams(req: Request): { limit: number; offset: number } {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100))
  const offset = Math.max(0, Number(req.query.offset) || 0)
  return { limit: Math.floor(limit), offset: Math.floor(offset) }
}

router.get(
  '/bookings',
  requireRoles('learner', 'parent', 'teacher', 'admin'),
  async (req, res) => {
    const me = await currentUser(req)
    if (!me) return res.status(401).json({ error: 'Sign in required' })
    const { limit, offset } = pageParams(req)

    let where = ''
    const params: unknown[] = []
    if (me.role === 'teacher') {
      where =
        'WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id = $1) OR learner_id = $1'
      params.push(me.id)
    } else if (me.role !== 'admin' && me.role !== 'owner') {
      where =
        'WHERE learner_id = $1 OR child_id IN (SELECT id FROM children WHERE parent_id = $1)'
      params.push(me.id)
    }
    // LIMIT/OFFSET are validated integers inlined as literals: MySQL
    // prepared statements do not reliably accept them as placeholders.
    const { rows } = await getDb().query(
      `SELECT * FROM bookings ${where}
        ORDER BY booking_date DESC, created_at DESC
        LIMIT ${limit} OFFSET ${offset}`,
      params,
    )
    res.json(rows.map(mapBooking))
  },
)

const FORMATS: Record<string, string> = {
  online: 'Online',
  Online: 'Online',
  'in-person': 'In person',
  'in person': 'In person',
  'In person': 'In person',
}

router.post(
  '/bookings',
  requireRoles('learner', 'parent'),
  rateLimit({ limit: 20, windowMs: 60 * 60 * 1000 }),
  async (req, res) => {
    const me = await currentUser(req)
    if (!me) return res.status(401).json({ error: 'Sign in required' })

    const teacherId = typeof req.body?.teacherId === 'string' ? req.body.teacherId.trim() : ''
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : ''
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : ''
    const time =
      typeof req.body?.time === 'string' && req.body.time.trim()
        ? req.body.time.trim()
        : null
    const format = FORMATS[String(req.body?.format ?? 'online')] ?? null
    const childId =
      typeof req.body?.childId === 'string' && req.body.childId.trim()
        ? req.body.childId.trim()
        : null
    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim().slice(0, 1000)
        : null
    const area =
      typeof req.body?.area === 'string' && req.body.area.trim()
        ? req.body.area.trim().slice(0, 255)
        : null

    if (!teacherId) return res.status(400).json({ error: 'teacherId is required' })
    if (!subject || subject.length > 255) {
      return res.status(400).json({ error: 'subject is required' })
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      return res.status(400).json({ error: 'date must be YYYY-MM-DD' })
    }
    // Allow one day of timezone slack (Ethiopia is UTC+3, server may be UTC).
    const earliest = new Date(Date.now() - 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10)
    if (date < earliest) {
      return res.status(400).json({ error: 'date cannot be in the past' })
    }
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return res.status(400).json({ error: 'time must be HH:MM' })
    }
    if (!format) {
      return res.status(400).json({ error: 'format must be online or in-person' })
    }

    const teacher = (
      await getDb().query('SELECT * FROM teachers WHERE id = $1 LIMIT 1', [teacherId])
    ).rows[0]
    if (!teacher) return res.status(404).json({ error: 'Teacher not found' })

    if (childId) {
      const child = (
        await getDb().query(
          'SELECT id FROM children WHERE id = $1 AND parent_id = $2 LIMIT 1',
          [childId, me.id],
        )
      ).rows[0]
      if (!child) {
        return res.status(400).json({ error: 'childId does not belong to your account' })
      }
    }

    const { rows } = await getDb().query(
      `INSERT INTO bookings
         (id, learner_id, child_id, teacher_id, subject, teacher, booking_date,
          booking_time, format, area, price_etb, status, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'requested', $12)
       RETURNING *`,
      [
        `b-${randomUUID()}`,
        me.id,
        childId,
        teacher.id,
        subject,
        teacher.name,
        date,
        time,
        format,
        area ?? teacher.area ?? null,
        Number(teacher.price_etb) || 0,
        note,
      ],
    )
    res.status(201).json(mapBooking(rows[0]))
  },
)

export default router
