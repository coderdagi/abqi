import { Router } from 'express'
import { getDb } from '../db'

const router = Router()

function toRequest(r: Record<string, any>) {
  return {
    id: r.id,
    learnerName: r.learner_name,
    learnerEmail: r.learner_email,
    teacherName: r.teacher_name,
    subject: r.subject,
    date: r.request_date,
    startTime: r.start_time,
    endTime: r.end_time,
    format: r.format,
    note: r.note ?? '',
    area: r.area ?? '',
    priceEtb: r.price_etb ?? undefined,
    status: r.status,
    createdAt: r.created_at,
  }
}

/** GET /api/requests — all lesson requests, newest first. */
router.get('/', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM lesson_requests ORDER BY created_at DESC',
  )
  res.json(rows.map(toRequest))
})

/** POST /api/requests — a learner asks a teacher for a lesson. */
router.post('/', async (req, res) => {
  const b = req.body ?? {}
  const required = ['learnerName', 'learnerEmail', 'teacherName', 'subject', 'date', 'startTime', 'endTime']
  const missing = required.filter((key) => typeof b[key] !== 'string' || !String(b[key]).trim())
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` })
  }
  const format = b.format === 'in-person' ? 'in-person' : 'online'
  const id = `req-${Date.now()}`
  const { rows } = await getDb().query(
    `INSERT INTO lesson_requests
       (id, learner_name, learner_email, teacher_name, subject, request_date,
        start_time, end_time, format, note, area, price_etb, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending', now())
     RETURNING *`,
    [
      id, b.learnerName, b.learnerEmail, b.teacherName, b.subject, b.date,
      b.startTime, b.endTime, format, b.note ?? '', b.area ?? '',
      Number.isFinite(Number(b.priceEtb)) ? Number(b.priceEtb) : null,
    ],
  )
  res.status(201).json(toRequest(rows[0]))
})

/** PATCH /api/requests/:id — teacher accepts / declines. */
router.patch('/:id', async (req, res) => {
  const status = req.body?.status
  if (!['pending', 'accepted', 'declined'].includes(status)) {
    return res.status(400).json({ error: 'status must be pending|accepted|declined' })
  }
  const { rows } = await getDb().query(
    'UPDATE lesson_requests SET status = $1 WHERE id = $2 RETURNING *',
    [status, req.params.id],
  )
  if (!rows[0]) return res.status(404).json({ error: 'Request not found' })
  res.json(toRequest(rows[0]))
})

export default router
