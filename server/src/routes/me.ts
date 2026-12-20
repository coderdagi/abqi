import { Router } from 'express'
import type { Request, Response } from 'express'
import { config } from '../config'
import { getDb, type Row } from '../db'
import { requireAuth, setSessionCookie, signSession } from '../auth'

/**
 * Current-user endpoints that power the Settings pages:
 *   GET   /api/me         → profile + saved preferences
 *   PATCH /api/me         → update name/phone and/or merge preferences
 *   GET   /api/me/prefs   → saved preferences object
 *   PUT   /api/me/prefs   → merge preferences (notifications, appearance…)
 *
 * When REQUIRE_AUTH is off (local/preview), an `email` query/body parameter is
 * accepted so mock sign-ins can still persist settings.
 */
const router = Router()

function emailFor(req: Request): string | null {
  if (req.user?.email) return req.user.email.toLowerCase()
  if (config.requireAuth) return null
  const fromQuery = typeof req.query.email === 'string' ? req.query.email : ''
  const fromBody =
    req.body && typeof req.body.email === 'string' ? req.body.email : ''
  const email = (fromQuery || fromBody).trim().toLowerCase()
  return email || null
}

function parseData(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : {}
    } catch {
      return {}
    }
  }
  return typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {}
}

/** Merge a patch into the stored prefs, one level deep per section. */
function mergePrefs(existing: Record<string, any>, patch: Record<string, any>) {
  const out: Record<string, any> = { ...existing }
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'prefs') continue
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      existing[key] &&
      typeof existing[key] === 'object' &&
      !Array.isArray(existing[key])
    ) {
      out[key] = { ...existing[key], ...value }
    } else {
      out[key] = value
    }
  }
  return out
}

async function loadPrefs(email: string): Promise<Record<string, any>> {
  const { rows } = await getDb().query(
    'SELECT data FROM user_prefs WHERE email = $1 LIMIT 1',
    [email],
  )
  return parseData(rows[0]?.data)
}

async function savePrefs(email: string, prefs: Record<string, any>) {
  const payload = JSON.stringify(prefs)
  await getDb().query(
    `INSERT INTO user_prefs (email, data, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (email) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [email, payload],
  )
}

/**
 * When a teacher saves their advanced profile, mirror the public fields onto
 * their linked `teachers` row (when one exists with user_id = user.id) so the
 * public teacher directory reflects the new subjects, price, area and bio.
 */
async function syncTeacherProfile(
  user: Record<string, any> | undefined,
  prefs: Record<string, any>,
  newName: string | null,
) {
  if (!user || user.role !== 'teacher') return
  const t = prefs.teacher
  if (!t || typeof t !== 'object' || Array.isArray(t)) return
  try {
    await getDb().query(
      `UPDATE teachers SET
         name = COALESCE($1, name),
         subjects = COALESCE($2, subjects),
         grades = COALESCE($3, grades),
         price_etb = COALESCE($4, price_etb),
         area = COALESCE($5, area),
         online = COALESCE($6, online),
         in_person = COALESCE($7, in_person),
         bio = COALESCE($8, bio)
       WHERE user_id = $9`,
      [
        newName ?? null,
        Array.isArray(t.subjects) ? JSON.stringify(t.subjects) : null,
        typeof t.grades === 'string' && t.grades.trim()
          ? t.grades.trim()
          : null,
        Number.isFinite(Number(t.priceEtb)) && t.priceEtb !== ''
          ? Math.max(0, Math.round(Number(t.priceEtb)))
          : null,
        typeof t.area === 'string' && t.area.trim() ? t.area.trim() : null,
        typeof t.online === 'boolean' ? t.online : null,
        typeof t.inPerson === 'boolean' ? t.inPerson : null,
        typeof t.bio === 'string' ? t.bio.slice(0, 2000) : null,
        user.id,
      ],
    )
  } catch {
    /* best effort - prefs are already saved */
  }
}

function mapUser(row: Row, prefs: Record<string, any>) {
  return {
    id: row?.id ?? null,
    name: row?.name ?? String(row?.email ?? '').split('@')[0] ?? '',
    email: row?.email ?? '',
    role: row?.role ?? 'user',
    phone: row?.phone ?? '',
    status: row?.status ?? 'active',
    createdAt: row?.created_at ?? null,
    prefs,
  }
}

/** GET /api/me — profile + prefs. */
router.get('/', requireAuth, async (req, res) => {
  const email = emailFor(req)
  if (!email) return res.status(401).json({ error: 'Sign in required' })
  const { rows } = await getDb().query(
    'SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1',
    [email],
  )
  const prefs = await loadPrefs(email)
  if (!rows[0]) {
    if (config.requireAuth) return res.status(404).json({ error: 'User not found' })
    return res.json(
      mapUser(
        {
          id: null,
          name: email.split('@')[0],
          email,
          role: 'user',
          status: 'active',
        },
        prefs,
      ),
    )
  }
  res.json(mapUser(rows[0], prefs))
})

/** PATCH /api/me — update display name/phone + merge preferences. */
router.patch('/', requireAuth, async (req, res) => {
  const email = emailFor(req)
  if (!email) return res.status(401).json({ error: 'Sign in required' })
  const b = req.body ?? {}

  const current = await getDb().query(
    'SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1',
    [email],
  )
  let user = current.rows[0]

  const newName =
    typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 80) : null
  const newPhone = typeof b.phone === 'string' ? b.phone.trim().slice(0, 40) : null

  if (user && (newName || newPhone !== null)) {
    const { rows } = await getDb().query(
      `UPDATE users SET name = $1, phone = $2, updated_at = now()
       WHERE id = $3 RETURNING *`,
      [newName ?? user.name, newPhone ?? user.phone, user.id],
    )
    user = rows[0] ?? user
    if (newName && req.user) {
      // Keep the session cookie in sync with the new name.
      setSessionCookie(
        res,
        signSession({ ...req.user, name: newName }),
      )
    }
  }

  let prefs = await loadPrefs(email)
  const patchSource =
    b.prefs && typeof b.prefs === 'object' && !Array.isArray(b.prefs)
      ? (b.prefs as Record<string, any>)
      : Object.fromEntries(
          Object.entries(b).filter(
            ([key]) => !['name', 'phone', 'email', 'prefs'].includes(key),
          ),
        )
  if (Object.keys(patchSource).length) {
    prefs = mergePrefs(prefs, patchSource)
    await savePrefs(email, prefs)
    await syncTeacherProfile(user, prefs, newName)
  }

  if (!user) {
    if (config.requireAuth) return res.status(404).json({ error: 'User not found' })
    return res.json(
      mapUser(
        {
          id: null,
          name: newName ?? email.split('@')[0],
          email,
          role: 'user',
          status: 'active',
          phone: newPhone ?? '',
        },
        prefs,
      ),
    )
  }
  res.json(mapUser(user, prefs))
})

/** GET /api/me/prefs */
router.get('/prefs', requireAuth, async (req, res) => {
  const email = emailFor(req)
  if (!email) return res.status(401).json({ error: 'Sign in required' })
  res.json(await loadPrefs(email))
})

/** PUT/PATCH /api/me/prefs — merge and persist preferences. */
async function updatePrefs(req: Request, res: Response) {
  const email = emailFor(req)
  if (!email) return res.status(401).json({ error: 'Sign in required' })
  const body =
    req.body && typeof req.body.prefs === 'object' && req.body.prefs !== null
      ? (req.body.prefs as Record<string, any>)
      : req.body && typeof req.body === 'object'
        ? (req.body as Record<string, any>)
        : {}
  const existing = await loadPrefs(email)
  const prefs = mergePrefs(existing, body)
  await savePrefs(email, prefs)
  res.json(prefs)
}

router.put('/prefs', requireAuth, updatePrefs)
router.patch('/prefs', requireAuth, updatePrefs)

export default router
