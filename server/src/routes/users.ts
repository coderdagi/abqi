import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { hash } from 'bcryptjs'
import { getDb, type Row } from '../db'
import { requireAdmin } from '../auth'

const router = Router()

/** Admin directory — powers /users (roles: owner/admin/teacher/learner/parent). */
function toUser(u: Row) {
  const parts = String(u.name).split(' ')
  return {
    id: u.id,
    firstName: parts[0] ?? u.name,
    lastName: parts.slice(1).join(' '),
    username: String(u.email).split('@')[0],
    email: u.email,
    phoneNumber: u.phone ?? '',
    status: u.status,
    role: u.role,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  }
}

router.use(requireAdmin)

/** GET /api/users — full directory. */
router.get('/', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM users ORDER BY created_at DESC',
  )
  res.json(rows.map(toUser))
})

/** POST /api/users — create an invited user with an unusable random password. */
router.post('/', async (req, res) => {
  const b = req.body ?? {}
  const email = String(b.email ?? '').trim().toLowerCase()
  const firstName = String(b.firstName ?? '').trim()
  const lastName = String(b.lastName ?? '').trim()
  if (!email || !firstName) {
    return res.status(400).json({ error: 'firstName and email are required' })
  }
  const role = ['owner', 'admin', 'teacher', 'learner', 'parent'].includes(b.role)
    ? b.role
    : 'learner'
  if ((role === 'owner' || role === 'admin') && req.user?.role !== 'owner') {
    return res
      .status(403)
      .json({ error: 'Only an owner can create admin or owner accounts' })
  }
  // Invited accounts cannot sign in until a real invite/set-password flow
  // exists; never create an active account with a shared known password.
  const status = 'invited'

  const { rows } = await getDb().query(
    `INSERT INTO users (id, email, password_hash, name, role, status, phone)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (email) DO NOTHING
     RETURNING *`,
    [
      `u-${Date.now()}`,
      email,
      await hash(randomBytes(32).toString('hex'), 10),
      `${firstName} ${lastName}`.trim(),
      role,
      status,
      b.phoneNumber ?? null,
    ],
  )
  if (!rows[0]) return res.status(409).json({ error: 'Email already exists' })
  res.status(201).json(toUser(rows[0]))
})

/** PATCH /api/users/:id — edit role, status, name, phone. */
router.patch('/:id', async (req, res) => {
  const b = req.body ?? {}
  const current = await getDb().query('SELECT * FROM users WHERE id = $1', [
    req.params.id,
  ])
  const user = current.rows[0]
  if (!user) return res.status(404).json({ error: 'User not found' })

  const role = ['owner', 'admin', 'teacher', 'learner', 'parent'].includes(b.role)
    ? b.role
    : 'learner'
  if ((role === 'owner' || role === 'admin') && req.user?.role !== 'owner') {
    return res
      .status(403)
      .json({ error: 'Only an owner can create admin or owner accounts' })
  }
  const status = ['active', 'inactive', 'invited', 'suspended'].includes(
    b.status,
  )
    ? b.status
    : user.status
  // Self/last-owner protection: nobody may demote, suspend or delete
  // themselves out of ownership, and the last owner cannot be removed.
  const isSelf = req.user?.email === user.email
  if (isSelf && (role !== user.role || status !== 'active')) {
    return res
      .status(403)
      .json({ error: 'You cannot change your own role or status' })
  }
  if (user.role === 'owner' && (role !== 'owner' || status !== 'active')) {
    const { rows: owners } = await getDb().query(
      "SELECT count(*) AS n FROM users WHERE role = 'owner' AND status = 'active'",
    )
    if (Number(owners[0]?.n ?? 0) <= 1) {
      return res
        .status(409)
        .json({ error: 'The last active owner cannot be demoted or suspended' })
    }
  }
  const name =
    typeof b.firstName === 'string' || typeof b.lastName === 'string'
      ? `${b.firstName ?? String(user.name).split(' ')[0]} ${b.lastName ?? String(user.name).split(' ').slice(1).join(' ')}`.trim()
      : user.name
  const phone = typeof b.phoneNumber === 'string' ? b.phoneNumber : user.phone

  const { rows } = await getDb().query(
    `UPDATE users SET role = $1, status = $2, name = $3, phone = $4, updated_at = now()
     WHERE id = $5 RETURNING *`,
    [role, status, name, phone, req.params.id],
  )
  res.json(toUser(rows[0]))
})

/** DELETE /api/users/:id */
router.delete('/:id', async (req, res) => {
  const current = await getDb().query('SELECT * FROM users WHERE id = $1', [
    req.params.id,
  ])
  const target = current.rows[0]
  if (!target) return res.status(404).json({ error: 'User not found' })
  if (req.user?.email === target.email) {
    return res.status(403).json({ error: 'You cannot delete your own account' })
  }
  if (target.role === 'owner') {
    const { rows: owners } = await getDb().query(
      "SELECT count(*) AS n FROM users WHERE role = 'owner' AND status = 'active'",
    )
    if (Number(owners[0]?.n ?? 0) <= 1) {
      return res
        .status(409)
        .json({ error: 'The last active owner cannot be deleted' })
    }
  }
  const { rowCount } = await getDb().query('DELETE FROM users WHERE id = $1', [
    req.params.id,
  ])
  if (!rowCount) return res.status(404).json({ error: 'User not found' })
  res.json({ ok: true })
})

export default router
