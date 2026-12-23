import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { config } from '../config'
import { getDb, type Row } from '../db'
import { requireStaff } from '../auth'
import { config as serverConfig } from '../config'
import { isAdminActor, isInlineSafeKind, uploadMatchesKind } from '../security'
import { randomUUID } from 'node:crypto'

/**
 * Real document storage: uploads land in server/uploads/ and are streamed
 * back through GET /api/documents/:id/file (inline preview or `?download=1`
 * attachment). Works identically on PGlite, PostgreSQL and MySQL.
 *
 * The `subject` column doubles as the document's category (Mathematics,
 * English, General...) so existing databases need no migration.
 */
const router = Router()

const MAX_BYTES = 15 * 1024 * 1024 // 15 MB per file

const MIME_KIND: [RegExp, string, string][] = [
  [/^application\/pdf$/i, 'pdf', 'pdf'],
  [/^image\/png$/i, 'png', 'png'],
  [/^image\/jpe?g$/i, 'jpg', 'jpg'],
  [/^image\/webp$/i, 'webp', 'webp'],
  [/^image\/gif$/i, 'gif', 'gif'],
  [/^application\/msword$/i, 'doc', 'doc'],
  [/wordprocessingml/i, 'docx', 'docx'],
  [/^application\/vnd\.ms-powerpoint$/i, 'ppt', 'ppt'],
  [/presentationml/i, 'pptx', 'pptx'],
  [/^application\/vnd\.ms-excel$/i, 'xls', 'xls'],
  [/spreadsheetml/i, 'xlsx', 'xlsx'],
  [/^text\/plain$/i, 'txt', 'txt'],
  [/^application\/zip$|^application\/x-zip-compressed$/i, 'zip', 'zip'],
]

const KNOWN_EXTS = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'txt',
  'zip',
]

export function kindFor(
  mimeType: string,
  fileName: string,
): { kind: string; ext: string } {
  const mime = (mimeType || '').split(';')[0].trim()
  for (const [re, kind, ext] of MIME_KIND) {
    if (re.test(mime)) return { kind, ext }
  }
  const ext = (fileName.split('.').pop() ?? '').toLowerCase()
  if (/^[a-z0-9]{1,8}$/.test(ext)) {
    const kind = KNOWN_EXTS.includes(ext) ? ext : 'other'
    return { kind, ext }
  }
  return { kind: 'other', ext: 'bin' }
}

export function mimeForExt(ext: string): string {
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    txt: 'text/plain; charset=utf-8',
    zip: 'application/zip',
  }
  return map[ext] ?? 'application/octet-stream'
}

function filePathFor(row: Row): string | null {
  if (!row.file_name || typeof row.file_name !== 'string') return null
  // Never allow a stored name to escape the uploads directory.
  const safe = path.basename(row.file_name)
  return path.join(config.filesDir, safe)
}

function categoryOf(row: Row): string {
  const raw = typeof row.subject === 'string' ? row.subject.trim() : ''
  return raw || 'General'
}

function mapDocument(row: Row) {
  const category = categoryOf(row)
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    fileUrl: `/api/documents/${row.id}/file`,
    sizeBytes: Number(row.size_bytes ?? 0),
    mimeType: row.mime_type,
    uploadedBy: row.uploaded_by ?? undefined,
    uploadedByName: row.uploaded_by_name ?? undefined,
    uploadedAt: row.uploaded_at,
    courseId: row.course_id ?? undefined,
    subject: category,
    category,
    downloadCount: Number(row.download_count ?? 0),
  }
}

let seq = 0

async function audit(actor: string, action: string, target: string) {
  try {
    await getDb().query(
      'INSERT INTO audit_log (id, action, actor, target) VALUES ($1, $2, $3, $4)',
      [`audit-${Date.now()}-${seq++}`, action, actor, target],
    )
  } catch {
    /* audit must never block storage */
  }
}

/**
 * GET /api/documents?q=&category=&kind=&sort=
 * Search engine endpoint: full-text-ish LIKE search across title, category,
 * type and uploader with category/type facets and sortable results.
 */
router.get('/', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : ''
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim() : ''
  const kind = typeof req.query.kind === 'string' ? req.query.kind.trim() : ''
  const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : ''

  const where: string[] = []
  const params: unknown[] = []
  const add = (clause: string, value: unknown) => {
    params.push(value)
    where.push(clause.replace('?', `$${params.length}`))
  }

  if (q) {
    // Every word must match somewhere; terms are ANDed together.
    for (const term of q.split(/\s+/).slice(0, 8)) {
      params.push(`%${term}%`)
      const p = `$${params.length}`
      where.push(
        `(LOWER(title) LIKE ${p} OR LOWER(COALESCE(subject, '')) LIKE ${p} OR LOWER(kind) LIKE ${p} OR LOWER(COALESCE(uploaded_by_name, '')) LIKE ${p})`,
      )
    }
  }
  if (category && category.toLowerCase() !== 'all') {
    if (category.toLowerCase() === 'general') {
      where.push("(subject IS NULL OR subject = '' OR LOWER(subject) = 'general')")
    } else {
      add("LOWER(COALESCE(subject, '')) = LOWER(?)", category)
    }
  }
  if (kind && kind.toLowerCase() !== 'all') {
    const k = kind.toLowerCase()
    const groups: Record<string, string[]> = {
      word: ['doc', 'docx'],
      powerpoint: ['ppt', 'pptx'],
      presentation: ['ppt', 'pptx'],
      excel: ['xls', 'xlsx'],
      spreadsheet: ['xls', 'xlsx'],
      image: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
      archive: ['zip'],
    }
    const kinds = groups[k] ?? [k]
    const start = params.length + 1
    params.push(...kinds)
    where.push(
      `LOWER(kind) IN (${kinds.map((_, i) => `$${start + i}`).join(', ')})`,
    )
  }

  const orderBy =
    sort === 'oldest'
      ? 'uploaded_at ASC'
      : sort === 'downloads'
        ? 'download_count DESC, uploaded_at DESC'
        : sort === 'title'
          ? 'LOWER(title) ASC'
          : sort === 'largest'
            ? 'size_bytes DESC, uploaded_at DESC'
            : 'uploaded_at DESC'

  const { rows } = await getDb().query(
    `SELECT * FROM documents${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${orderBy}`,
    params,
  )
  res.json(rows.map(mapDocument))
})

/** GET /api/documents/categories - category facets with counts. */
router.get('/categories', async (_req, res) => {
  const { rows } = await getDb().query(
    "SELECT COALESCE(NULLIF(TRIM(subject), ''), 'General') AS category, count(*) AS n FROM documents GROUP BY COALESCE(NULLIF(TRIM(subject), ''), 'General')",
  )
  const facets = rows
    .map((r) => ({ name: String(r.category), count: Number(r.n ?? 0) }))
    .sort((a, b) => {
      if (a.name === 'General') return 1
      if (b.name === 'General') return -1
      return a.name.localeCompare(b.name)
    })
  res.json(facets)
})

/** POST /api/documents - upload a base64-encoded file (PDF, image...). */
router.post('/', requireStaff, async (req, res) => {
  const b = req.body ?? {}
  const title = typeof b.title === 'string' ? b.title.trim() : ''
  const dataBase64 = typeof b.dataBase64 === 'string' ? b.dataBase64 : ''
  if (!title) return res.status(400).json({ error: 'title is required' })
  if (!dataBase64) return res.status(400).json({ error: 'file data is required' })

  const raw = dataBase64.replace(/^data:[^;]+;base64,/, '')
  let buffer: Buffer
  try {
    buffer = Buffer.from(raw, 'base64')
  } catch {
    return res.status(400).json({ error: 'file data is not valid base64' })
  }
  if (!buffer.length) return res.status(400).json({ error: 'file is empty' })
  if (buffer.length > MAX_BYTES) {
    return res.status(413).json({ error: 'File is larger than 15 MB' })
  }

  const fileName = typeof b.fileName === 'string' ? b.fileName : ''
  const mimeType =
    typeof b.mimeType === 'string' && b.mimeType.trim()
      ? b.mimeType.trim()
      : 'application/octet-stream'
  const fromMime = kindFor(mimeType, fileName)
  // Never trust the declared MIME/extension: binary kinds must match
  // magic bytes, text must not be HTML/script (stored-XSS guard).
  if (!uploadMatchesKind(buffer, fromMime.kind)) {
    return res
      .status(415)
      .json({ error: 'File content does not match its declared type' })
  }
  const ext = fromMime.ext || 'bin'
  const id = `doc-${randomUUID()}`
  const storedName = `${id}.${ext}`

  await fs.promises.mkdir(config.filesDir, { recursive: true })
  await fs.promises.writeFile(path.join(config.filesDir, storedName), buffer)

  const actor = req.user?.email ?? 'demo@abqi.com'
  const actorName = req.user?.name ?? actor
  const rawCategory =
    typeof b.category === 'string'
      ? b.category
      : typeof b.subject === 'string'
        ? b.subject
        : ''
  const category = rawCategory.trim().slice(0, 64) || 'General'
  const courseId =
    typeof b.courseId === 'string' && b.courseId.trim()
      ? b.courseId.trim()
      : null

  const { rows } = await getDb().query(
    `INSERT INTO documents
       (id, title, kind, mime_type, size_bytes, file_name, file_url,
        uploaded_by, uploaded_by_name, course_id, subject)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      id,
      title,
      fromMime.kind,
      // Store the canonical MIME for the sniffed kind, not client input.
      mimeForExt(ext),
      buffer.length,
      storedName,
      `/api/documents/${id}/file`,
      actor,
      actorName,
      courseId,
      category,
    ],
  )
  await audit(actor, 'document.upload', `${id} (${title}, ${category}, ${buffer.length} bytes)`)
  res.status(201).json(mapDocument(rows[0]))
})

/** PATCH /api/documents/:id - rename or move to another category. */
router.patch('/:id', requireStaff, async (req, res) => {
  const { rows: existingRows } = await getDb().query(
    'SELECT * FROM documents WHERE id = $1',
    [req.params.id],
  )
  const row = existingRows[0]
  if (!row) return res.status(404).json({ error: 'Document not found' })
  if (
    serverConfig.requireAuth &&
    !isAdminActor(req.user) &&
    row.uploaded_by !== req.user?.email
  ) {
    return res.status(403).json({ error: 'Not your document' })
  }
  const b = req.body ?? {}
  const title =
    typeof b.title === 'string' && b.title.trim()
      ? b.title.trim()
      : (row.title as string)
  const rawCategory =
    typeof b.category === 'string'
      ? b.category
      : typeof b.subject === 'string'
        ? b.subject
        : ''
  const category = rawCategory.trim().slice(0, 64) || categoryOf(row)
  const { rows } = await getDb().query(
    `UPDATE documents SET title = $1, subject = $2
     WHERE id = $3 RETURNING *`,
    [title, category, row.id],
  )
  await audit(
    req.user?.email ?? 'demo@abqi.com',
    'document.update',
    `${row.id} (${title}, ${category})`,
  )
  res.json(mapDocument(rows[0] ?? { ...row, title, subject: category }))
})

/** GET /api/documents/:id/file - inline read or `?download=1` attachment. */
router.get('/:id/file', async (req, res) => {
  const { rows } = await getDb().query('SELECT * FROM documents WHERE id = $1', [
    req.params.id,
  ])
  const row = rows[0]
  if (!row) return res.status(404).json({ error: 'Document not found' })

  const filePath = filePathFor(row)
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found on disk' })
  }

  const download = req.query.download === '1' || req.query.download === 'true'
  const ext = path.extname(filePath).replace('.', '') || 'bin'
  const safeName = String(row.title)
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .slice(0, 80)
  // Canonical content type + nosniff + sandboxed CSP; only pdf/images may
  // render inline, everything else downloads as an attachment.
  res.setHeader('Content-Type', mimeForExt(ext))
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
  res.setHeader(
    'Content-Disposition',
    `${download || !isInlineSafeKind(ext) ? 'attachment' : 'inline'}; filename="${safeName}.${ext}"`,
  )
  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate')

  if (download) {
    try {
      await getDb().query(
        'UPDATE documents SET download_count = download_count + 1 WHERE id = $1',
        [row.id],
      )
    } catch {
      /* count is best-effort */
    }
  }
  res.sendFile(filePath)
})

/** DELETE /api/documents/:id - remove the row and its file. */
router.delete('/:id', requireStaff, async (req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM documents WHERE id = $1',
    [req.params.id],
  )
  const row = rows[0]
  if (!row) return res.status(404).json({ error: 'Document not found' })
  if (
    serverConfig.requireAuth &&
    !isAdminActor(req.user) &&
    row.uploaded_by !== req.user?.email
  ) {
    return res.status(403).json({ error: 'Not your document' })
  }

  await getDb().query('DELETE FROM documents WHERE id = $1', [row.id])
  const filePath = filePathFor(row)
  if (filePath) {
    await fs.promises.unlink(filePath).catch(() => undefined)
  }
  await audit(req.user?.email ?? 'demo@abqi.com', 'document.delete', row.id)
  res.json({ ok: true })
})

export default router
