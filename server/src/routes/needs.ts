import { Router } from 'express'
import { getDb } from '../db'

/**
 * "Student needs" API — the reverse marketplace.
 *
 * A learner posts what they want to learn, teachers approach with an offer,
 * the learner accepts one and later reviews the teacher. The client keeps a
 * cookie copy so the preview works offline; these endpoints are the source of
 * truth when the server runs.
 */

const router = Router()

function toNeed(r: Record<string, any>) {
  return {
    id: r.id,
    title: r.title,
    subject: r.subject,
    level: r.level,
    goal: r.goal,
    format: r.format,
    area: r.area ?? '',
    budgetEtb: r.budget_etb ?? 0,
    frequency: r.frequency ?? '',
    schedule: r.schedule ?? '',
    learnerName: r.learner_name,
    learnerEmail: r.learner_email,
    forName: r.for_name ?? 'Myself',
    status: r.status,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    matchedOfferId: r.matched_offer_id ?? undefined,
    matchedTeacherName: r.matched_teacher_name ?? undefined,
    completedAt: r.completed_at ?? undefined,
    reviewed: Boolean(r.reviewed),
    urgent: Boolean(r.urgent),
    views: r.views ?? 0,
  }
}

function toOffer(r: Record<string, any>) {
  return {
    id: r.id,
    needId: r.need_id,
    teacherId: r.teacher_id ?? '',
    teacherName: r.teacher_name,
    teacherEmail: r.teacher_email,
    rating: Number(r.rating ?? 0),
    priceEtb: r.price_etb ?? 0,
    availability: r.availability ?? '',
    message: r.message ?? '',
    format: r.format,
    status: r.status,
    createdAt: r.created_at,
  }
}

function toReview(r: Record<string, any>) {
  return {
    id: r.id,
    needId: r.need_id,
    teacherId: r.teacher_id ?? '',
    teacherName: r.teacher_name,
    by: r.author,
    stars: r.stars,
    text: r.body ?? '',
    createdAt: r.created_at,
  }
}

const NEED_STATUS = ['open', 'matched', 'closed']
const OFFER_STATUS = ['sent', 'accepted', 'declined', 'withdrawn']

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** GET /api/needs — the whole board: needs, approaches and reviews. */
router.get('/', async (_req, res) => {
  const db = getDb()
  const [needs, offers, reviews] = await Promise.all([
    db.query('SELECT * FROM learning_needs ORDER BY created_at DESC'),
    db.query('SELECT * FROM need_offers ORDER BY created_at DESC'),
    db.query('SELECT * FROM need_reviews ORDER BY created_at DESC'),
  ])
  res.json({
    needs: needs.rows.map(toNeed),
    offers: offers.rows.map(toOffer),
    reviews: reviews.rows.map(toReview),
  })
})

/** POST /api/needs — a learner posts what they want to learn. */
router.post('/', async (req, res) => {
  const b = req.body ?? {}
  const missing = ['title', 'subject', 'goal', 'learnerName', 'learnerEmail'].filter(
    (key) => !isText(b[key])
  )
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` })
  }

  const level = ['beginner', 'intermediate', 'advanced', 'any'].includes(b.level)
    ? b.level
    : 'any'
  const format = ['online', 'in-person', 'both'].includes(b.format) ? b.format : 'both'
  const id = isText(b.id) ? b.id : `need-${Date.now()}`
  const budget = Number(b.budgetEtb)

  const { rows } = await getDb().query(
    `INSERT INTO learning_needs
       (id, title, subject, level, goal, format, area, budget_etb, frequency,
        schedule, learner_name, learner_email, for_name, status, expires_at,
        urgent, views, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'open',$14,$15,0, now())
     RETURNING *`,
    [
      id,
      b.title,
      b.subject,
      level,
      b.goal,
      format,
      b.area ?? '',
      Number.isFinite(budget) ? budget : 0,
      b.frequency ?? '',
      b.schedule ?? '',
      b.learnerName,
      b.learnerEmail,
      b.forName ?? 'Myself',
      b.expiresAt ?? new Date(Date.now() + 14 * 86_400_000).toISOString(),
      Boolean(b.urgent),
    ]
  )
  res.status(201).json(toNeed(rows[0]))
})

/** PATCH /api/needs/:id — match, complete, close or flag a request. */
router.patch('/:id', async (req, res) => {
  const b = req.body ?? {}
  const sets: string[] = []
  const params: unknown[] = []

  if (b.status !== undefined) {
    if (!NEED_STATUS.includes(b.status)) {
      return res.status(400).json({ error: 'status must be open|matched|closed' })
    }
    params.push(b.status)
    sets.push(`status = $${params.length}`)
  }
  if (b.matchedOfferId !== undefined) {
    params.push(b.matchedOfferId)
    sets.push(`matched_offer_id = $${params.length}`)
  }
  if (b.matchedTeacherName !== undefined) {
    params.push(b.matchedTeacherName)
    sets.push(`matched_teacher_name = $${params.length}`)
  }
  if (b.completedAt !== undefined) {
    params.push(b.completedAt)
    sets.push(`completed_at = $${params.length}`)
  }
  if (b.urgent !== undefined) {
    params.push(Boolean(b.urgent))
    sets.push(`urgent = $${params.length}`)
  }
  if (b.views !== undefined) {
    params.push(Number(b.views) || 0)
    sets.push(`views = $${params.length}`)
  }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' })

  params.push(req.params.id)
  const { rows } = await getDb().query(
    `UPDATE learning_needs SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  )
  if (!rows[0]) return res.status(404).json({ error: 'Request not found' })
  res.json(toNeed(rows[0]))
})

/** POST /api/needs/:id/offers — a teacher approaches the learner. */
router.post('/:id/offers', async (req, res) => {
  const b = req.body ?? {}
  const needId = req.params.id
  const missing = ['teacherName', 'teacherEmail', 'message'].filter((key) => !isText(b[key]))
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` })
  }
  const price = Number(b.priceEtb)
  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({ error: 'priceEtb must be a positive number' })
  }

  const need = await getDb().query('SELECT status FROM learning_needs WHERE id = $1', [needId])
  if (!need.rows[0]) return res.status(404).json({ error: 'Request not found' })
  if (need.rows[0].status !== 'open') {
    return res.status(409).json({ error: 'Request is no longer open' })
  }

  const format = ['online', 'in-person', 'both'].includes(b.format) ? b.format : 'online'
  const id = isText(b.id) ? b.id : `offer-${Date.now()}`
  const rating = Number(b.rating)

  const { rows } = await getDb().query(
    `INSERT INTO need_offers
       (id, need_id, teacher_id, teacher_name, teacher_email, rating, price_etb,
        availability, message, format, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'sent', now())
     RETURNING *`,
    [
      id,
      needId,
      b.teacherId ?? null,
      b.teacherName,
      b.teacherEmail,
      Number.isFinite(rating) ? rating : null,
      price,
      b.availability ?? '',
      b.message,
      format,
    ]
  )
  res.status(201).json(toOffer(rows[0]))
})

/** PATCH /api/needs/:id/offers/:offerId — accept, decline or withdraw. */
router.patch('/:id/offers/:offerId', async (req, res) => {
  const status = req.body?.status
  if (!OFFER_STATUS.includes(status)) {
    return res.status(400).json({ error: 'status must be sent|accepted|declined|withdrawn' })
  }
  const { rows } = await getDb().query(
    'UPDATE need_offers SET status = $1 WHERE id = $2 RETURNING *',
    [status, req.params.offerId]
  )
  if (!rows[0]) return res.status(404).json({ error: 'Approach not found' })
  res.json(toOffer(rows[0]))
})

/** POST /api/needs/:id/reviews — the learner reviews the matched teacher. */
router.post('/:id/reviews', async (req, res) => {
  const b = req.body ?? {}
  const needId = req.params.id
  const missing = ['teacherName', 'by', 'text'].filter((key) => !isText(b[key]))
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` })
  }
  const stars = Number(b.stars)
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ error: 'stars must be 1–5' })
  }

  const id = isText(b.id) ? b.id : `review-${Date.now()}`
  const db = getDb()
  const { rows } = await db.query(
    `INSERT INTO need_reviews (id, need_id, teacher_id, teacher_name, author, stars, body, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7, now())
     RETURNING *`,
    [id, needId, b.teacherId ?? null, b.teacherName, b.by, stars, b.text]
  )
  await db.query('UPDATE learning_needs SET reviewed = $1 WHERE id = $2', [true, needId])
  res.status(201).json(toReview(rows[0]))
})

export default router
