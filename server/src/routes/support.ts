import { Router } from 'express'
import { getDb } from '../db'

/**
 * Peer support circles: `students` (learners helping learners) and `teachers`
 * (cover, mentoring, resources). The client keeps a cookie copy so the preview
 * works offline; these endpoints persist the rooms when the server runs.
 */

const router = Router()

const KINDS = ['question', 'buddy', 'tip', 'cover', 'mentor', 'resource']
const ROOMS = ['students', 'teachers']
/** A kind only exists inside one room — cover requests have no place among students. */
const ROOM_KINDS: Record<string, string[]> = {
  students: ['question', 'buddy', 'tip'],
  teachers: ['question', 'cover', 'mentor', 'resource'],
}
const STATUSES = ['open', 'resolved', 'closed']

function toPost(r: Record<string, any>) {
  return {
    id: r.id,
    room: r.room,
    kind: r.kind,
    title: r.title,
    body: r.body,
    subject: r.subject ?? '',
    stage: r.stage ?? '',
    place: r.place ?? undefined,
    when: r.schedule ?? undefined,
    authorName: r.author_name,
    authorEmail: r.author_email,
    authorRole: r.author_role,
    anonymous: Boolean(r.anonymous),
    status: r.status,
    acceptedReplyId: r.accepted_reply_id ?? undefined,
    helpfulBy: Array.isArray(r.helpful_by) ? r.helpful_by : [],
    flagged: Boolean(r.flagged),
    hidden: Boolean(r.hidden),
    createdAt: r.created_at,
  }
}

function toReply(r: Record<string, any>) {
  return {
    id: r.id,
    postId: r.post_id,
    body: r.body,
    authorName: r.author_name,
    authorEmail: r.author_email,
    authorRole: r.author_role,
    anonymous: Boolean(r.anonymous),
    helpfulBy: Array.isArray(r.helpful_by) ? r.helpful_by : [],
    hidden: Boolean(r.hidden),
    createdAt: r.created_at,
  }
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** GET /api/support?room=teachers — both rooms, newest first. */
router.get('/', async (req, res) => {
  const room = req.query.room
  const db = getDb()
  const posts = ROOMS.includes(String(room))
    ? await db.query('SELECT * FROM support_posts WHERE room = $1 ORDER BY created_at DESC', [room])
    : await db.query('SELECT * FROM support_posts ORDER BY created_at DESC')
  const replies = await db.query('SELECT * FROM support_replies ORDER BY created_at ASC')
  res.json({ posts: posts.rows.map(toPost), replies: replies.rows.map(toReply) })
})

/** POST /api/support — a learner or teacher starts a thread. */
router.post('/', async (req, res) => {
  const b = req.body ?? {}
  if (!ROOMS.includes(b.room)) return res.status(400).json({ error: 'room must be students|teachers' })
  if (!KINDS.includes(b.kind)) return res.status(400).json({ error: `kind must be ${KINDS.join('|')}` })
  if (!ROOM_KINDS[b.room].includes(b.kind)) {
    return res.status(400).json({ error: `kind ${b.kind} does not belong in the ${b.room} room` })
  }

  const missing = ['title', 'body', 'authorName', 'authorEmail', 'authorRole'].filter(
    (key) => !isText(b[key])
  )
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` })
  }

  const id = isText(b.id) ? b.id : `sp-${Date.now()}`
  const { rows } = await getDb().query(
    `INSERT INTO support_posts
       (id, room, kind, title, body, subject, stage, place, schedule, author_name,
        author_email, author_role, anonymous, status, helpful_by, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'open','{}', now())
     RETURNING *`,
    [
      id,
      b.room,
      b.kind,
      b.title,
      b.body,
      b.subject ?? '',
      b.stage ?? '',
      b.place ?? null,
      b.when ?? null,
      b.authorName,
      b.authorEmail,
      b.authorRole,
      Boolean(b.anonymous),
    ]
  )
  res.status(201).json(toPost(rows[0]))
})

/** PATCH /api/support/:id — resolve, close, flag or hide. */
router.patch('/:id', async (req, res) => {
  const b = req.body ?? {}
  const sets: string[] = []
  const params: unknown[] = []

  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) {
      return res.status(400).json({ error: `status must be ${STATUSES.join('|')}` })
    }
    params.push(b.status)
    sets.push(`status = $${params.length}`)
  }
  if (b.acceptedReplyId !== undefined) {
    params.push(b.acceptedReplyId)
    sets.push(`accepted_reply_id = $${params.length}`)
  }
  if (b.flagged !== undefined) {
    params.push(Boolean(b.flagged))
    sets.push(`flagged = $${params.length}`)
  }
  if (b.hidden !== undefined) {
    params.push(Boolean(b.hidden))
    sets.push(`hidden = $${params.length}`)
  }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' })

  params.push(req.params.id)
  const { rows } = await getDb().query(
    `UPDATE support_posts SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  )
  if (!rows[0]) return res.status(404).json({ error: 'Post not found' })
  res.json(toPost(rows[0]))
})

/** POST /api/support/:id/replies — answer a thread. */
router.post('/:id/replies', async (req, res) => {
  const b = req.body ?? {}
  const missing = ['body', 'authorName', 'authorEmail', 'authorRole'].filter(
    (key) => !isText(b[key])
  )
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` })
  }

  const parent = await getDb().query('SELECT status FROM support_posts WHERE id = $1', [
    req.params.id,
  ])
  if (!parent.rows[0]) return res.status(404).json({ error: 'Post not found' })
  if (parent.rows[0].status === 'closed') {
    return res.status(409).json({ error: 'This thread is closed' })
  }

  const id = isText(b.id) ? b.id : `sr-${Date.now()}`
  const { rows } = await getDb().query(
    `INSERT INTO support_replies
       (id, post_id, body, author_name, author_email, author_role, anonymous, helpful_by, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'{}', now())
     RETURNING *`,
    [
      id,
      req.params.id,
      b.body,
      b.authorName,
      b.authorEmail,
      b.authorRole,
      Boolean(b.anonymous),
    ]
  )
  res.status(201).json(toReply(rows[0]))
})

export default router
