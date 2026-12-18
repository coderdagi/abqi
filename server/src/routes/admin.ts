import { Router } from 'express'
import { getDb } from '../db'
import { requireAdmin } from '../auth'

const router = Router()

router.use(requireAdmin)

/** GET /api/admin/overview — live platform figures. */
router.get('/overview', async (_req, res) => {
  const db = getDb()
  const [users, bookings, pendingRequests, pendingRides, unverified] =
    await Promise.all([
      // Portable aggregates: SUM(CASE WHEN…) works on PostgreSQL and MySQL.
      db.query(
        `SELECT count(*) AS total,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended,
                SUM(CASE WHEN role IN ('admin','owner') THEN 1 ELSE 0 END) AS admins
         FROM users`,
      ),
      db.query('SELECT count(*) AS n FROM bookings'),
      db.query(
        "SELECT count(*) AS n FROM lesson_requests WHERE status = 'pending'",
      ),
      db.query(
        "SELECT count(*) AS n FROM rides WHERE status = 'requested'",
      ),
      db.query(
        "SELECT count(*) AS n FROM teachers WHERE verified = false",
      ),
    ])
  const n = (row: Record<string, any>, key: string) => Number(row[key] ?? 0)
  res.json({
    totalUsers: n(users.rows[0], 'total'),
    activeUsers: n(users.rows[0], 'active'),
    suspendedUsers: n(users.rows[0], 'suspended'),
    adminUsers: n(users.rows[0], 'admins'),
    bookings: n(bookings.rows[0], 'n'),
    pendingRequests: n(pendingRequests.rows[0], 'n'),
    pendingRides: n(pendingRides.rows[0], 'n'),
    unverifiedTeachers: n(unverified.rows[0], 'n'),
  })
})

/** GET /api/admin/rides — travel claims (spec §7). */
router.get('/rides', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM rides ORDER BY requested_at DESC',
  )
  res.json(
    rows.map((r) => ({
      id: r.id,
      teacherName: r.teacher_name,
      bookingRef: r.booking_ref,
      from: r.from_loc,
      to: r.to_loc,
      km: Number(r.km),
      claimEtb: r.claim_etb,
      status: r.status,
      requestedAt: r.requested_at,
    })),
  )
})

/** GET /api/admin/payouts — weekly teacher payouts. */
router.get('/payouts', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM payouts ORDER BY created_at DESC',
  )
  res.json(
    rows.map((p) => ({
      id: p.id,
      teacherName: p.teacher_name,
      amountEtb: p.amount_etb,
      period: p.period,
      status: p.status,
      method: p.method,
      createdAt: p.created_at,
    })),
  )
})

/** GET /api/admin/audit — append-only audit log (spec: never editable). */
router.get('/audit', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM audit_log ORDER BY acted_at DESC',
  )
  res.json(
    rows.map((a) => ({
      id: a.id,
      action: a.action,
      actor: a.actor,
      target: a.target,
      at: a.acted_at,
    })),
  )
})

/** GET /api/admin/materials — uploads + 15-day refresh rule (spec R10). */
router.get('/materials', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM materials ORDER BY uploaded_at DESC',
  )
  res.json(
    rows.map((m) => ({
      id: m.id,
      teacherName: m.teacher_name,
      subject: m.subject,
      title: m.title,
      kind: m.kind,
      uploadedAt: m.uploaded_at,
      nextDueAt: m.next_due_at,
      overdue: m.next_due_at ? new Date(m.next_due_at).getTime() < Date.now() : false,
    })),
  )
})

export default router
