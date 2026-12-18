import { Router } from 'express'
import { getDb } from '../db'

const router = Router()

function toNotification(n: Record<string, any>) {
  return {
    id: n.id,
    title: n.title,
    body: n.body,
    kind: n.kind,
    read: Boolean(n.is_read),
    createdAt: n.created_at,
  }
}

/** GET /api/notifications?email= — bell dropdown + /notifications page. */
router.get('/', async (req, res) => {
  const email = String(req.query.email ?? '').trim()
  const { rows } = email
    ? await getDb().query(
        'SELECT * FROM notifications WHERE email = $1 ORDER BY created_at DESC',
        [email],
      )
    : await getDb().query('SELECT * FROM notifications ORDER BY created_at DESC')
  res.json(rows.map(toNotification))
})

/** POST /api/notifications/:id/read */
router.post('/:id/read', async (req, res) => {
  const { rows } = await getDb().query(
    'UPDATE notifications SET is_read = true WHERE id = $1 RETURNING *',
    [req.params.id],
  )
  if (!rows[0]) return res.status(404).json({ error: 'Notification not found' })
  res.json(toNotification(rows[0]))
})

/** POST /api/notifications/read-all?email= */
router.post('/read-all', async (req, res) => {
  const email = String(req.query.email ?? '').trim()
  const { rowCount } = email
    ? await getDb().query(
        'UPDATE notifications SET is_read = true WHERE email = $1',
        [email],
      )
    : await getDb().query('UPDATE notifications SET is_read = true')
  res.json({ ok: true, updated: rowCount })
})

export default router
