import { Router } from 'express'
import { getDb, type Row } from '../db'

const router = Router()

/** Maps a teachers row to the Teacher shape used by the frontend. */
function toTeacher(row: Row) {
  return {
    id: row.id,
    name: row.name,
    subjects: row.subjects ?? [],
    grades: row.grades,
    rating: Number(row.rating),
    reviews: row.reviews,
    priceEtb: row.price_etb,
    area: row.area,
    online: row.online,
    inPerson: row.in_person,
    verified: row.verified,
    bio: row.bio,
    freeTimes: row.free_times ?? [],
    recentReviews: row.recent_reviews ?? [],
  }
}

/**
 * GET /api/teachers?q=&subject=&area=&format=&sort=
 * Powers the /teachers search page (spec: subject · area · online/in-person).
 */
router.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase()
  const subject = String(req.query.subject ?? '').trim()
  const area = String(req.query.area ?? '').trim()
  const format = String(req.query.format ?? '').trim() // 'online' | 'in-person'
  const sort = String(req.query.sort ?? '').trim() // 'rating' | 'price' | 'reviews'

  const where: string[] = []
  const params: unknown[] = []
  const add = (clause: string, value: unknown) => {
    params.push(value)
    where.push(clause.replace('?', `$${params.length}`))
  }

  if (q) {
    params.push(`%${q}%`)
    const p = `$${params.length}`
    where.push(`(lower(name) LIKE ${p} OR lower(bio) LIKE ${p} OR lower(grades) LIKE ${p} OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(subjects) s WHERE s ILIKE ${p}))`)
  }
  if (subject) add('subjects @> ?::jsonb', JSON.stringify([subject]))
  if (area) add('area = ?', area)
  if (format === 'online') where.push('online = true')
  if (format === 'in-person') where.push('in_person = true')

  const orderBy =
    sort === 'price' ? 'price_etb ASC' : sort === 'reviews' ? 'reviews DESC' : 'rating DESC, reviews DESC'

  const { rows } = await getDb().query(
    `SELECT * FROM teachers${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${orderBy}`,
    params,
  )
  res.json(rows.map(toTeacher))
})

/** GET /api/teachers/:id */
router.get('/:id', async (req, res) => {
  const { rows } = await getDb().query('SELECT * FROM teachers WHERE id = $1', [
    req.params.id,
  ])
  if (!rows[0]) return res.status(404).json({ error: 'Teacher not found' })
  res.json(toTeacher(rows[0]))
})

export default router
