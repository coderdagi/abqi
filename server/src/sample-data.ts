import fs from 'node:fs'
import path from 'node:path'
import { config } from './config'
import type { Db } from './db'
import { buildPdf } from './pdf'
import {
  documents as seedDocuments,
  liveSessions,
  getTeacher,
} from '../../src/lib/db'

/**
 * Idempotent top-up for databases seeded by an older version: creates the
 * sample documents (real PDFs on disk) and sample live classes when their
 * tables are empty. Runs on every boot and does nothing once populated.
 */

const PDF_BODIES: Record<string, string[]> = {
  'doc-001': [
    'Abqi - Mathematics Syllabus (Grades 6-12)',
    'Term 1: Whole numbers, fractions, decimals and percentages.',
    'Term 2: Algebraic expressions, linear equations and inequalities.',
    'Term 3: Geometry, measurement, data handling and probability.',
    'Assessment: weekly worksheets, two mid-term tests and a final exam.',
    'Office hours: Saturday 16:00-17:00 online via the Live classes page.',
  ],
  'doc-002': [
    'Abqi - English Grammar Notes',
    '1. Present simple: habits and facts. Example: She studies every day.',
    '2. Present continuous: actions happening now. Example: They are reading.',
    '3. Past simple: completed actions. Example: We visited the library.',
    '4. Articles: a / an before singular countable nouns; the for specific ones.',
    'Practice: write five sentences for each tense and bring them to class.',
  ],
  'doc-003': [
    'Abqi - Physics Lab Notes',
    'Experiment 1: Measuring length, mass and time with standard units.',
    'Experiment 2: Simple circuits - series and parallel connections.',
    'Experiment 3: Force and motion - speed = distance / time.',
    'Experiment 4: Heat transfer - conduction, convection and radiation.',
    'Safety: always switch off the power supply before changing a circuit.',
  ],
  'doc-004': [
    'Abqi - Guitar Chord Charts for Beginners',
    'C major: x-3-2-0-1-0. Strum from the 5th string down.',
    'G major: 3-2-0-0-0-3. Keep the wrist relaxed.',
    'A minor: x-0-2-2-1-0. Fingers close to the frets.',
    'F major (easy): x-x-3-2-1-1. Barre strings 1 and 2 with one finger.',
    'Practice each chord for two minutes, then switch every four beats.',
  ],
}

const DOC_CATEGORIES: Record<string, string> = {
  'doc-001': 'Mathematics',
  'doc-002': 'English',
  'doc-003': 'Physics',
  'doc-004': 'Music',
}

export async function ensureFeatureSamples(db: Db): Promise<void> {
  // 1. Real sample PDF documents.
  const docsCount = await db.query('SELECT count(*) AS n FROM documents')
  if (Number(docsCount.rows[0]?.n ?? 0) === 0) {
    await fs.promises.mkdir(config.filesDir, { recursive: true })
    for (const doc of seedDocuments) {
      const fileName = `${doc.id}.pdf`
      const pdf = buildPdf(doc.title, PDF_BODIES[doc.id] ?? [
        `${doc.title} - Abqi class material.`,
        'Open this PDF in class or download it for offline study.',
      ])
      await fs.promises.writeFile(path.join(config.filesDir, fileName), pdf)
      const category =
        doc.category ??
        doc.subject ??
        DOC_CATEGORIES[doc.id] ??
        'General'
      await db.query(
        `INSERT INTO documents
           (id, title, kind, mime_type, size_bytes, file_name, file_url,
            uploaded_by, uploaded_by_name, uploaded_at, course_id, subject, download_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT DO NOTHING`,
        [
          doc.id,
          doc.title,
          'pdf',
          'application/pdf',
          pdf.length,
          fileName,
          doc.fileUrl,
          doc.uploadedBy,
          doc.uploadedByName ??
            getTeacher(doc.uploadedBy)?.name ??
            null,
          doc.uploadedAt,
          doc.courseId ?? null,
          category,
          doc.downloadCount,
        ],
      )
    }
    console.log('[seed] created sample PDF documents')
  }

  // Backfill categories / uploader names for databases seeded by an older
  // build (where every sample document had no subject yet).
  for (const doc of seedDocuments) {
    const category =
      doc.category ?? doc.subject ?? DOC_CATEGORIES[doc.id] ?? 'General'
    const uploaderName =
      doc.uploadedByName ?? getTeacher(doc.uploadedBy)?.name ?? null
    await db
      .query(
        `UPDATE documents SET subject = $1
         WHERE id = $2 AND (subject IS NULL OR subject = '')`,
        [category, doc.id],
      )
      .catch(() => undefined)
    if (uploaderName) {
      await db
        .query(
          `UPDATE documents SET uploaded_by_name = $1
           WHERE id = $2 AND (uploaded_by_name IS NULL OR uploaded_by_name = '')`,
          [uploaderName, doc.id],
        )
        .catch(() => undefined)
    }
  }

  // 2. Sample live classes.
  const liveCount = await db.query('SELECT count(*) AS n FROM live_sessions')
  if (Number(liveCount.rows[0]?.n ?? 0) === 0) {
    for (const session of liveSessions) {
      await db.query(
        `INSERT INTO live_sessions
           (id, title, subject, teacher_name, teacher_email, stream_url, starts_at, status, description, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT DO NOTHING`,
        [
          session.id,
          session.title,
          session.subject ?? null,
          session.teacherName,
          session.teacherEmail ?? null,
          session.streamUrl,
          session.startsAt,
          session.status,
          session.description ?? null,
          session.createdAt ?? new Date().toISOString(),
        ],
      )
    }
    console.log('[seed] created sample live classes')
  }
}
