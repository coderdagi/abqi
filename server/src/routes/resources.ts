import { Router } from 'express'
import { getDb } from '../db'

/**
 * Read endpoints for the learner/parent pages. Shapes mirror src/lib/db.ts
 * exactly so the existing components render unchanged.
 */
const router = Router()

/** GET /api/bookings — booking rows (child → teacher, lifecycle status). */
router.get('/bookings', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM bookings ORDER BY booking_date DESC',
  )
  res.json(
    rows.map((b) => ({
      id: b.id,
      childId: b.child_id,
      teacherId: b.teacher_id,
      subject: b.subject,
      teacher: b.teacher,
      date: b.booking_date,
      time: b.booking_time,
      format: b.format,
      area: b.area ?? undefined,
      priceEtb: b.price_etb,
      status: b.status,
      note: b.note ?? undefined,
      rejectReason: b.reject_reason ?? undefined,
    })),
  )
})

/** GET /api/lessons — upcoming (lesson_when) + past (lesson_date) rows. */
router.get('/lessons', async (_req, res) => {
  const { rows } = await getDb().query('SELECT * FROM lessons ORDER BY id DESC')
  res.json(
    rows.map((l) => ({
      id: l.id,
      subject: l.subject,
      teacher: l.teacher,
      when: l.lesson_when ?? undefined,
      date: l.lesson_date ?? undefined,
      format: l.format,
      link: l.link ?? undefined,
      place: l.place ?? undefined,
      attended: l.attended == null ? undefined : Boolean(l.attended),
      notes: l.notes ?? undefined,
      homework: l.homework ?? undefined,
      rated: l.rated,
      canDispute: Boolean(l.can_dispute),
    })),
  )
})

const STATUS_CLASS: Record<string, string> = {
  Verified: 'text-success',
  'Checking receipt': 'text-warning',
  Refunded: 'text-muted-foreground',
}

/** GET /api/payments — payment history (amount rendered as 'ETB 600'). */
router.get('/payments', async (_req, res) => {
  const { rows } = await getDb().query('SELECT * FROM payments ORDER BY paid_on DESC')
  res.json(
    rows.map((p) => ({
      id: p.id,
      subject: p.subject,
      date: p.paid_on,
      amount: `ETB ${Number(p.amount_etb).toLocaleString('en-US')}`,
      status: p.status,
      statusClass: STATUS_CLASS[p.status] ?? 'text-muted-foreground',
      reference: p.reference,
    })),
  )
})

/** GET /api/children — family accounts (parent = parent_id → users.id). */
router.get('/children', async (_req, res) => {
  const { rows } = await getDb().query('SELECT * FROM children ORDER BY name')
  res.json(
    rows.map((c) => ({
      id: c.id,
      parentId: c.parent_id,
      name: c.name,
      grade: c.grade,
      birthYear: c.birth_year,
      subjects: c.subjects ?? [],
      consent: c.consent,
    })),
  )
})

/** GET /api/progress — subject mastery percentages. */
router.get('/progress', async (_req, res) => {
  const { rows } = await getDb().query('SELECT * FROM progress ORDER BY subject')
  res.json(rows.map((p) => ({ subject: p.subject, percent: p.percent })))
})

export default router
