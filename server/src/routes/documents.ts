import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { config } from '../config'
import { getDb, type Row } from '../db'
import { requireAuth } from '../auth'

/**
 * Real document storage: uploads land in server/data/files/ and are streamed
 * back through GET /api/documents/:id/file (inline preview or `?download=1`
 * attachment). Works identically on PGlite, PostgreSQL and MySQL.
 */
const router = Router()

const MAX_BYTES = 15 * 1024 * 1024 // 15 MB per file

const MIME_KIND: [RegExp, string, string][] = [
  [/^application\/pdf$/i, 'pdf', 'pdf'],
  [/^application\/msword$/i, 'doc', 'doc'],
  [/wordprocessingml/i, 'docx', 'docx'],
  [/^application\/vnd\.ms-powerpoint$/i, 'ppt', 'ppt'],
  [/presentationml/i, 'pptx', 'pptx'],
  [/^application\/vnd\.ms-excel$/i, 'xls', 'xls'],
  [/spreadsheetml/i, 'xlsx', 'xlsx'],
  [/^text\/plain$/i, 'txt', 'txt'],
  [/^application\/zip$|^application\/x-zip-compressed$/i, 'zip', 'zip'],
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
    const kind = [
      'pdf',
      'doc',
      'docx',
      'ppt',
      'pptx',
      'xls',
      'xlsx',
      'txt',
      'zip',
    ].includes(ext)
      ? ext
      : 'other'
    return { kind, ext }
  }
  return { kind: 'other', ext: 'bin' }
}

export function mimeForExt(ext: string): string {
  const map: Record<string, string> = {
    pdf: 'application/pdf',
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

function mapDocument(row: Row) {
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
    subject: row.subject ?? undefined,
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

/** GET /api/documents — every stored document, newest first. */
router.get('/', async (_req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM documents ORDER BY uploaded_at DESC',
  )
  res.json(rows.map(mapDocument))
})

/** POST /api/documents — upload a base64-encoded file (PDF etc.). */
router.post('/', requireAuth, async (req, res) => {
  const b = req.body ?? {}
  const title = typeof b.title === 'string' ? b.title.trim() : ''
  const dataBase64 =
    typeof b.dataBase64 === 'string' ? b.dataBase64 : ''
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
  const ext = fromMime.ext || 'bin'
  const id = `doc-${Date.now().toString(36)}-${(seq++).toString(36)}`
  const storedName = `${id}.${ext}`

  await fs.promises.mkdir(config.filesDir, { recursive: true })
  await fs.promises.writeFile(path.join(config.filesDir, storedName), buffer)

  const actor = req.user?.email ?? 'demo@abki.com'
  const actorName = req.user?.name ?? actor
  const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : null
  const courseId = typeof b.courseId === 'string' && b.courseId.trim() ? b.courseId.trim() : null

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
      mimeType.startsWith('application/') || mimeType.startsWith('text/')
        ? mimeType
        : mimeForExt(ext),
      buffer.length,
      storedName,
      `/api/documents/${id}/file`,
      actor,
      actorName,
      courseId,
      subject,
    ],
  )
  await audit(actor, 'document.upload', `${id} (${title}, ${buffer.length} bytes)`)
  res.status(201).json(mapDocument(rows[0]))
})

/** GET /api/documents/:id/file — inline read or `?download=1` attachment. */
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
  res.setHeader('Content-Type', row.mime_type || mimeForExt(ext))
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${safeName}.${ext}"`,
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

/** DELETE /api/documents/:id — remove the row and its file. */
router.delete('/:id', requireAuth, async (req, res) => {
  const { rows } = await getDb().query(
    'SELECT * FROM documents WHERE id = $1',
    [req.params.id],
  )
  const row = rows[0]
  if (!row) return res.status(404).json({ error: 'Document not found' })

  await getDb().query('DELETE FROM documents WHERE id = $1', [row.id])
  const filePath = filePathFor(row)
  if (filePath) {
    await fs.promises.unlink(filePath).catch(() => undefined)
  }
  await audit(req.user?.email ?? 'demo@abki.com', 'document.delete', row.id)
  res.json({ ok: true })
})

export default router
