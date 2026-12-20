import { Router } from 'express'
import { getDb } from '../db'

/**
 * Threaded messages for matched learning requests.
 *
 * One thread per match — the learner (or their parent) and the teacher share it.
 * The client keeps a cookie copy so the preview works offline; these endpoints
 * persist the conversation when the server runs.
 */

const router = Router()

function toMessage(r: Record<string, any>) {
  return {
    id: r.id,
    from: r.author,
    body: r.body,
    at: r.created_at,
  }
}

/** GET /api/threads/:threadId — every message in one conversation. */
router.get('/:threadId', async (req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM thread_messages WHERE thread_id = $1 ORDER BY created_at ASC',
    [req.params.threadId]
  )
  res.json(rows.map(toMessage))
})

/** POST /api/threads/:needId/messages — append a message to the thread. */
router.post('/:needId/messages', async (req, res) => {
  const b = req.body ?? {}
  const message = b.message ?? {}
  const threadId = typeof b.threadId === 'string' && b.threadId ? b.threadId : null
  const author = message.from
  const body = message.body

  if (!threadId) return res.status(400).json({ error: 'threadId is required' })
  if (!['learner', 'teacher', 'system'].includes(author)) {
    return res.status(400).json({ error: 'from must be learner|teacher|system' })
  }
  if (typeof body !== 'string' || !body.trim()) {
    return res.status(400).json({ error: 'body is required' })
  }

  const id = typeof message.id === 'string' && message.id ? message.id : `msg-${Date.now()}`
  const { rows } = await getDb().query(
    `INSERT INTO thread_messages (id, thread_id, need_id, author, body, created_at)
     VALUES ($1,$2,$3,$4,$5, now())
     RETURNING *`,
    [id, threadId, req.params.needId ?? null, author, body.trim()]
  )
  res.status(201).json(toMessage(rows[0]))
})

export default router
