import { Router } from 'express'
import type { Request } from 'express'
import { getDb } from '../db'
import { requireAuth, requireAdmin, requireStaff } from '../auth'
import { config } from '../config'
import {
  allowedBookingTransitions,
  canAccessBooking,
  canAccessChild,
  isAdminActor,
} from '../security'

/**
 * Write endpoints for every action that used to be a frontend "(preview)"
 * toast. Every mutation appends to audit_log (spec: append-only) and, when an
 * email can be resolved, creates a notification for the affected user.
 *
 * Offline behaviour lives in the frontend: if the API is unreachable the UI
 * keeps its seed data and old preview toasts (see src/lib/mutate.ts).
 */
const router = Router()

const BOOKING_STATUSES = [
  'requested',
  'accepted',
  'awaiting_verification',
  'confirmed',
  'completed',
  'declined',
  'cancelled',
  'refunded',
]

const PAYMENT_STATUSES = ['Verified', 'Checking receipt', 'Refunded']

let seq = 0
function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${(seq++).toString(36)}`
}

function actorOf(req: Request): string {
  // No fabricated demo identity in audit rows: preview mode is labeled.
  return req.user?.email ?? 'preview-mode (unauthenticated)'
}

/**
 * Ownership gate for booking writes. When REQUIRE_AUTH is on (always in
 * production mode) the actor must be the booking's parent, its teacher,
 * or admin/owner, and the status transition must be allowed for them.
 * Preview mode (auth off, local only) keeps the old demo behaviour.
 */
async function bookingAccess(req: Request, bookingId: string) {
  const { rows } = await getDb().query(
    `SELECT b.*, u.email AS parent_email, tu.email AS teacher_user_email
       FROM bookings b
       LEFT JOIN children c ON c.id = b.child_id
       LEFT JOIN users u ON u.id = c.parent_id
       LEFT JOIN teachers t ON t.id = b.teacher_id
       LEFT JOIN users tu ON tu.id = t.user_id
      WHERE b.id = $1`,
    [bookingId],
  )
  const booking = rows[0]
  if (!booking) return { booking: null, allowed: false, isParent: false, isTeacher: false }
  if (!config.requireAuth) {
    return { booking, allowed: true, isParent: true, isTeacher: true }
  }
  const actor = req.user
  const isParent = Boolean(actor && booking.parent_email === actor.email)
  const isTeacher = Boolean(
    actor &&
      (booking.teacher_user_email === actor.email ||
        (actor.role === 'teacher' && booking.teacher === actor.name)),
  )
  const allowed =
    isAdminActor(actor) ||
    canAccessBooking(
      actor,
      {
        parentEmail: booking.parent_email,
        teacherUserEmail: booking.teacher_user_email,
        teacherName: booking.teacher,
      },
      actor?.name,
    )
  return { booking, allowed, isParent, isTeacher }
}

async function writeAudit(action: string, actor: string, target: string) {
  await getDb().query(
    'INSERT INTO audit_log (id, action, actor, target) VALUES ($1, $2, $3, $4)',
    [newId('audit'), action, actor, target],
  )
}

async function notify(
  email: string | null | undefined,
  title: string,
  body: string,
  kind: 'booking' | 'payment' | 'lesson' | 'payout' | 'system',
) {
  if (!email) return
  await getDb().query(
    'INSERT INTO notifications (id, email, title, body, kind) VALUES ($1, $2, $3, $4, $5)',
    [newId('notif'), email, title, body, kind],
  )
}

/** booking → child → parent user email (best effort). */
async function parentEmailForBooking(bookingId: string): Promise<string | null> {
  const { rows } = await getDb().query(
    `SELECT u.email AS email
       FROM bookings b
       JOIN children c ON c.id = b.child_id
       JOIN users u ON u.id = c.parent_id
      WHERE b.id = $1`,
    [bookingId],
  )
  return rows[0]?.email ?? null
}

function mapBooking(b: Record<string, any>) {
  return {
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
  }
}

function mapLesson(l: Record<string, any>) {
  return {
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
  }
}

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

/** PATCH /api/bookings/:id/status — lifecycle transition (cancel, decline…). */
router.patch('/bookings/:id/status', requireAuth, async (req, res) => {
  const status = req.body?.status
  if (!BOOKING_STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${BOOKING_STATUSES.join('|')}` })
  }
  const rejectReason =
    typeof req.body?.rejectReason === 'string' ? req.body.rejectReason : null
  const id = String(req.params.id)
  const access = await bookingAccess(req, id)
  if (!access.booking) return res.status(404).json({ error: 'Booking not found' })
  if (!access.allowed) return res.status(403).json({ error: 'Not your booking' })
  if (
    config.requireAuth &&
    status !== access.booking.status &&
    !allowedBookingTransitions(
      req.user,
      access.isParent,
      access.isTeacher,
      access.booking.status,
    ).includes(status)
  ) {
    return res.status(409).json({
      error: `Status transition ${access.booking.status} -> ${status} is not allowed for this actor`,
    })
  }
  await getDb().query(
    'UPDATE bookings SET status = $1, reject_reason = COALESCE($2, reject_reason) WHERE id = $3',
    [status, rejectReason, id],
  )
  const { rows } = await getDb().query('SELECT * FROM bookings WHERE id = $1', [id])
  if (!rows[0]) return res.status(404).json({ error: 'Booking not found' })
  await writeAudit('booking.status', actorOf(req), `${id} → ${status}`)
  await notify(
    await parentEmailForBooking(id),
    'Booking updated',
    `Your ${rows[0].subject} booking is now "${status.replace('_', ' ')}".`,
    'booking',
  )
  res.json(mapBooking(rows[0]))
})

/**
 * POST /api/bookings/:id/payment — learner says "I have paid":
 * creates a receipt row (Checking receipt) and moves the booking to
 * awaiting_verification. Admin verification happens in PATCH /payments/:id.
 */
router.post('/bookings/:id/payment', requireAuth, async (req, res) => {
  const db = getDb()
  const access = await bookingAccess(req, String(req.params.id))
  const booking = access.booking
  if (!booking) return res.status(404).json({ error: 'Booking not found' })
  if (!access.allowed || (config.requireAuth && !access.isParent && !isAdminActor(req.user))) {
    return res.status(403).json({ error: 'Only the booking parent can submit payment' })
  }
  if (booking.status === 'awaiting_verification') {
    return res.status(409).json({ error: 'A receipt is already being checked' })
  }
  if (booking.status !== 'accepted') {
    return res.status(409).json({ error: `Cannot pay a booking in status "${booking.status}"` })
  }

  await db.query(
    `INSERT INTO payments (id, subject, paid_on, amount_etb, status, reference)
     VALUES ($1, $2, $3, $4, 'Checking receipt', $5)`,
    [newId('pay'), booking.subject, new Date().toISOString().slice(0, 10), booking.price_etb, booking.id],
  )
  await db.query('UPDATE bookings SET status = $1 WHERE id = $2', [
    'awaiting_verification',
    booking.id,
  ])
  const fresh = await db.query('SELECT * FROM bookings WHERE id = $1', [booking.id])
  await writeAudit('booking.receipt', actorOf(req), booking.id)
  await notify(
    await parentEmailForBooking(booking.id),
    'Receipt submitted',
    `We received your receipt for ${booking.subject} — verification target is 12 hours.`,
    'payment',
  )
  res.status(201).json(mapBooking(fresh.rows[0]))
})

/* ------------------------------------------------------------------ */
/* Lessons                                                             */
/* ------------------------------------------------------------------ */

/**
 * PATCH /api/lessons/:id — rating, dispute, attendance and notes.
 * Body: { rated?, dispute?, attended?, notes?, homework? }
 */
router.patch('/lessons/:id', requireAuth, async (req, res) => {
  const b = req.body ?? {}
  // Lessons have no ownership columns in the Express schema, so teaching
  // fields (attendance/notes/homework) are staff-only; rating/dispute stay
  // available to signed-in learners. Documented quarantine limitation.
  if (
    config.requireAuth &&
    (b.attended !== undefined || b.notes !== undefined || b.homework !== undefined) &&
    !['teacher', 'admin', 'owner'].includes(req.user?.role ?? '')
  ) {
    return res.status(403).json({ error: 'Teacher or admin role required' })
  }
  const sets: string[] = []
  const values: unknown[] = []
  // Every clause takes its placeholder from one shared counter so a
  // placeholder-less clause (can_dispute = false) cannot desync the numbering.
  const push = (clause: (n: number) => string, value: unknown) => {
    values.push(value)
    sets.push(clause(values.length))
  }

  if (b.rated !== undefined) {
    const rated = Number(b.rated)
    if (!Number.isInteger(rated) || rated < 0 || rated > 5) {
      return res.status(400).json({ error: 'rated must be an integer 0-5' })
    }
    push((n) => `rated = $${n}`, rated)
  }
  if (b.dispute === true) {
    sets.push('can_dispute = false')
  }
  if (b.attended !== undefined) {
    push((n) => `attended = $${n}`, Boolean(b.attended))
  }
  if (typeof b.notes === 'string') {
    push((n) => `notes = $${n}`, b.notes)
  }
  if (typeof b.homework === 'string') {
    push((n) => `homework = $${n}`, b.homework)
  }
  if (!sets.length) return res.status(400).json({ error: 'No valid fields to update' })

  await getDb().query(
    `UPDATE lessons SET ${sets.join(', ')} WHERE id = $${values.length + 1}`,
    [...values, String(req.params.id)],
  )
  const fresh = await getDb().query('SELECT * FROM lessons WHERE id = $1', [
    String(req.params.id),
  ])
  if (!fresh.rows[0]) return res.status(404).json({ error: 'Lesson not found' })

  if (b.rated !== undefined) await writeAudit('lesson.rate', actorOf(req), `${req.params.id} → ${b.rated}★`)
  if (b.dispute === true) await writeAudit('lesson.dispute', actorOf(req), String(req.params.id))
  res.json(mapLesson(fresh.rows[0]))
})

/* ------------------------------------------------------------------ */
/* Payments (admin verification loop)                                  */
/* ------------------------------------------------------------------ */

/**
 * PATCH /api/payments/:id — admin verifies or rejects a receipt.
 * Body: { action: 'verify' | 'reject' }
 *   verify → payment Verified + booking (reference) confirmed
 *   reject → payment row deleted + booking back to "accepted" for retry
 */
router.patch('/payments/:id', requireAdmin, async (req, res) => {
  const action = req.body?.action
  if (action !== 'verify' && action !== 'reject') {
    return res.status(400).json({ error: "action must be 'verify' or 'reject'" })
  }
  const db = getDb()
  const { rows } = await db.query('SELECT * FROM payments WHERE id = $1', [req.params.id])
  const payment = rows[0]
  if (!payment) return res.status(404).json({ error: 'Payment not found' })

  const bookingRef = payment.reference
  const isBooking = (
    await db.query('SELECT id FROM bookings WHERE id = $1', [bookingRef])
  ).rows[0]

  if (action === 'verify') {
    if (payment.status === 'Verified') {
      return res.status(409).json({ error: 'Payment already verified' })
    }
    await db.query("UPDATE payments SET status = 'Verified' WHERE id = $1", [payment.id])
    if (isBooking) {
      await db.query(
        "UPDATE bookings SET status = 'confirmed' WHERE id = $1 AND status = 'awaiting_verification'",
        [bookingRef],
      )
      await notify(
        await parentEmailForBooking(bookingRef),
        'Payment verified',
        `Your payment for ${payment.subject} is confirmed — the class link is now available.`,
        'payment',
      )
    }
    await writeAudit('payment.verify', actorOf(req), payment.id)
    return res.json({ ok: true, action, paymentId: payment.id })
  }

  // Reject: never destroy a verified payment record. (The Express schema
  // has no 'rejected' payment status, so an unverified receipt row is
  // removed and the audit log keeps the trail; production Supabase keeps
  // rejected payment_receipts rows.)
  if (payment.status === 'Verified') {
    return res.status(409).json({ error: 'A verified payment cannot be rejected' })
  }
  await db.query('DELETE FROM payments WHERE id = $1', [payment.id])
  if (isBooking) {
    await db.query(
      "UPDATE bookings SET status = 'accepted' WHERE id = $1 AND status = 'awaiting_verification'",
      [bookingRef],
    )
    await notify(
      await parentEmailForBooking(bookingRef),
      'Receipt rejected',
      `The receipt for ${payment.subject} could not be verified — please submit it again.`,
      'payment',
    )
  }
  await writeAudit('payment.reject', actorOf(req), payment.id)
  res.json({ ok: true, action, paymentId: payment.id })
})

/** GET /api/admin/payments/queue — receipts waiting for verification. */
router.get('/admin/payments/queue', requireAdmin, async (_req, res) => {
  const { rows } = await getDb().query(
    `SELECT p.id, p.reference, p.paid_on, p.amount_etb, p.subject,
            c.name AS learner, b.id AS booking_id
       FROM payments p
       LEFT JOIN bookings b ON b.id = p.reference
       LEFT JOIN children c ON c.id = b.child_id
      WHERE p.status = 'Checking receipt'
      ORDER BY p.paid_on DESC`,
  )
  const now = Date.now()
  res.json(
    rows.map((p) => {
      const paid = Date.parse(p.paid_on)
      const age = Number.isNaN(paid)
        ? 'new'
        : (() => {
            const hours = Math.max(0, Math.floor((now - paid) / 3_600_000))
            return hours < 48 ? `${hours}h` : `${Math.floor(hours / 24)}d`
          })()
      return {
        id: p.id,
        learner: p.learner ?? p.subject,
        amount: `ETB ${Number(p.amount_etb).toLocaleString('en-US')}`,
        txn: p.reference,
        proof: 'receipt submitted',
        age,
      }
    }),
  )
})

/* ------------------------------------------------------------------ */
/* Children (parent CRUD)                                              */
/* ------------------------------------------------------------------ */

async function resolveParentId(req: Request): Promise<string | null> {
  if (!req.user) return null
  const { rows } = await getDb().query('SELECT id FROM users WHERE email = $1', [req.user.email])
  return rows[0]?.id ?? null
}

function mapChild(c: Record<string, any>) {
  return {
    id: c.id,
    parentId: c.parent_id,
    name: c.name,
    grade: c.grade,
    birthYear: c.birth_year,
    subjects: c.subjects ?? [],
    consent: c.consent,
  }
}

/** POST /api/children — add a child account. */
router.post('/children', requireAuth, async (req, res) => {
  const b = req.body ?? {}
  const name = typeof b.name === 'string' ? b.name.trim() : ''
  if (!name) return res.status(400).json({ error: 'name is required' })
  const id = newId('child')
  const { rows } = await getDb().query(
    `INSERT INTO children (id, parent_id, name, grade, birth_year, subjects, consent)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      id,
      await resolveParentId(req),
      name,
      typeof b.grade === 'string' ? b.grade : null,
      Number.isFinite(Number(b.birthYear)) && b.birthYear !== '' ? Number(b.birthYear) : null,
      JSON.stringify(Array.isArray(b.subjects) ? b.subjects : []),
      typeof b.consent === 'string' ? b.consent : null,
    ],
  )
  await writeAudit('child.create', actorOf(req), `${id} (${name})`)
  res.status(201).json(mapChild(rows[0]))
})

/** PATCH /api/children/:id — edit a child account. */
router.patch('/children/:id', requireAuth, async (req, res) => {
  const b = req.body ?? {}
  const sets: string[] = []
  const values: unknown[] = []
  if (typeof b.name === 'string' && b.name.trim()) {
    sets.push(`name = $${values.length + 1}`)
    values.push(b.name.trim())
  }
  if (typeof b.grade === 'string') {
    sets.push(`grade = $${values.length + 1}`)
    values.push(b.grade)
  }
  if (b.birthYear !== undefined) {
    sets.push(`birth_year = $${values.length + 1}`)
    values.push(Number.isFinite(Number(b.birthYear)) ? Number(b.birthYear) : null)
  }
  if (Array.isArray(b.subjects)) {
    sets.push(`subjects = $${values.length + 1}`)
    values.push(JSON.stringify(b.subjects))
  }
  if (typeof b.consent === 'string') {
    sets.push(`consent = $${values.length + 1}`)
    values.push(b.consent)
  }
  if (!sets.length) return res.status(400).json({ error: 'No valid fields to update' })
  if (config.requireAuth) {
    const existing = await getDb().query('SELECT * FROM children WHERE id = $1', [
      req.params.id,
    ])
    if (!existing.rows[0]) return res.status(404).json({ error: 'Child not found' })
    const parentId = await resolveParentId(req)
    if (!canAccessChild(req.user, { parentId: existing.rows[0].parent_id }, parentId)) {
      return res.status(403).json({ error: 'Not your child profile' })
    }
  }
  const sql = sets.join(', ')
  const { rows } = await getDb().query(
    `UPDATE children SET ${sql} WHERE id = $${values.length + 1} RETURNING *`,
    [...values, req.params.id],
  )
  if (!rows[0]) return res.status(404).json({ error: 'Child not found' })
  await writeAudit('child.update', actorOf(req), String(req.params.id))
  res.json(mapChild(rows[0]))
})

/** DELETE /api/children/:id — remove a child (blocked while bookings exist). */
router.delete('/children/:id', requireAuth, async (req, res) => {
  const db = getDb()
  if (config.requireAuth) {
    const existing = await db.query('SELECT * FROM children WHERE id = $1', [
      req.params.id,
    ])
    if (!existing.rows[0]) return res.status(404).json({ error: 'Child not found' })
    const parentId = await resolveParentId(req)
    if (!canAccessChild(req.user, { parentId: existing.rows[0].parent_id }, parentId)) {
      return res.status(403).json({ error: 'Not your child profile' })
    }
  }
  const referenced = await db.query('SELECT count(*) AS n FROM bookings WHERE child_id = $1', [
    req.params.id,
  ])
  if (referenced.rows[0].n > 0) {
    return res.status(409).json({ error: 'This child has bookings — cancel them first' })
  }
  const { rows } = await db.query('DELETE FROM children WHERE id = $1 RETURNING id, name', [
    req.params.id,
  ])
  if (!rows[0]) return res.status(404).json({ error: 'Child not found' })
  await writeAudit('child.delete', actorOf(req), `${req.params.id} (${rows[0].name})`)
  res.json({ ok: true, id: rows[0].id })
})

/* ------------------------------------------------------------------ */
/* Progress (teacher records mastery)                                  */
/* ------------------------------------------------------------------ */

/** PATCH /api/progress/:subject — upsert a mastery percentage. */
router.patch('/progress/:subject', requireStaff, async (req, res) => {
  const percent = Number(req.body?.percent)
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    return res.status(400).json({ error: 'percent must be an integer 0-100' })
  }
  const subject = decodeURIComponent(String(req.params.subject))
  const { rows } = await getDb().query(
    `INSERT INTO progress (subject, percent) VALUES ($1, $2)
     ON CONFLICT (subject) DO UPDATE SET percent = EXCLUDED.percent
     RETURNING *`,
    [subject, percent],
  )
  await writeAudit('progress.update', actorOf(req), `${subject} → ${percent}%`)
  res.json({ subject: rows[0].subject, percent: rows[0].percent })
})

/* ------------------------------------------------------------------ */
/* Admin: rides, payouts, teachers                                      */
/* ------------------------------------------------------------------ */

function mapRide(r: Record<string, any>) {
  return {
    id: r.id,
    teacherName: r.teacher_name,
    bookingRef: r.booking_ref,
    from: r.from_loc,
    to: r.to_loc,
    km: Number(r.km),
    claimEtb: r.claim_etb,
    status: r.status,
    requestedAt: r.requested_at,
  }
}

/** PATCH /api/admin/rides/:id — approve / reject / mark paid. */
router.patch('/admin/rides/:id', requireAdmin, async (req, res) => {
  const action = req.body?.action
  const statusByAction: Record<string, string> = {
    approve: 'approved',
    reject: 'rejected',
    paid: 'paid',
  }
  const status = statusByAction[action]
  if (!status) return res.status(400).json({ error: "action must be approve|reject|paid" })
  const db = getDb()
  const existing = await db.query('SELECT * FROM rides WHERE id = $1', [req.params.id])
  if (!existing.rows[0]) return res.status(404).json({ error: 'Ride not found' })
  if (existing.rows[0].status !== 'requested' && status !== 'paid') {
    return res.status(409).json({ error: `Ride already ${existing.rows[0].status}` })
  }
  const { rows } = await db.query('UPDATE rides SET status = $1 WHERE id = $2 RETURNING *', [
    status,
    req.params.id,
  ])
  await writeAudit('ride.decision', actorOf(req), `${req.params.id} → ${status}`)
  res.json(mapRide(rows[0]))
})

function mapPayout(p: Record<string, any>) {
  return {
    id: p.id,
    teacherName: p.teacher_name,
    amountEtb: p.amount_etb,
    period: p.period,
    status: p.status,
    method: p.method,
    createdAt: p.created_at,
  }
}

/** POST /api/admin/payouts — create a payout for a teacher. */
router.post('/admin/payouts', requireAdmin, async (req, res) => {
  const b = req.body ?? {}
  const teacherName = typeof b.teacherName === 'string' ? b.teacherName.trim() : ''
  const amountEtb = Number(b.amountEtb)
  if (!teacherName) return res.status(400).json({ error: 'teacherName is required' })
  if (!Number.isInteger(amountEtb) || amountEtb <= 0) {
    return res.status(400).json({ error: 'amountEtb must be a positive integer' })
  }
  const id = newId('po')
  const { rows } = await getDb().query(
    `INSERT INTO payouts (id, teacher_name, amount_etb, period, status, method, created_at)
     VALUES ($1, $2, $3, $4, 'pending', $5, now()) RETURNING *`,
    [id, teacherName, amountEtb, typeof b.period === 'string' ? b.period : null, typeof b.method === 'string' ? b.method : null],
  )
  const { rows: teacherRows } = await getDb().query(
    `SELECT u.email AS email FROM teachers t JOIN users u ON u.id = t.user_id WHERE t.name = $1`,
    [teacherName],
  )
  await notify(
    teacherRows[0]?.email,
    'Payout queued',
    `ETB ${amountEtb.toLocaleString('en-US')} is queued for your next payout run.`,
    'payout',
  )
  await writeAudit('payout.create', actorOf(req), `${id} (${teacherName} · ETB ${amountEtb})`)
  res.status(201).json(mapPayout(rows[0]))
})

/** PATCH /api/admin/payouts/:id — advance a payout's status. */
router.patch('/admin/payouts/:id', requireAdmin, async (req, res) => {
  const status = req.body?.status
  if (!['pending', 'processing', 'sent', 'failed'].includes(status)) {
    return res.status(400).json({ error: 'status must be pending|processing|sent|failed' })
  }
  const { rows } = await getDb().query('UPDATE payouts SET status = $1 WHERE id = $2 RETURNING *', [
    status,
    req.params.id,
  ])
  if (!rows[0]) return res.status(404).json({ error: 'Payout not found' })
  await writeAudit('payout.status', actorOf(req), `${req.params.id} → ${status}`)
  res.json(mapPayout(rows[0]))
})

/** PATCH /api/admin/teachers/:id — verify / unverify a teacher (spec §6). */
router.patch('/admin/teachers/:id', requireAdmin, async (req, res) => {
  if (typeof req.body?.verified !== 'boolean') {
    return res.status(400).json({ error: 'verified must be a boolean' })
  }
  const { rows } = await getDb().query('UPDATE teachers SET verified = $1 WHERE id = $2 RETURNING *', [
    req.body.verified,
    req.params.id,
  ])
  if (!rows[0]) return res.status(404).json({ error: 'Teacher not found' })
  await writeAudit(
    'teacher.verification',
    actorOf(req),
    `${req.params.id} → ${req.body.verified ? 'verified' : 'unverified'}`,
  )
  res.json({ id: rows[0].id, name: rows[0].name, verified: Boolean(rows[0].verified) })
})

export default router
