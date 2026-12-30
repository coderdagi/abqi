/**
 * Teacher verification documents — private Supabase Storage bucket
 * `teacher-documents` (public=false) + `teacher_documents` table.
 * RLS: a teacher reads/writes only their own folder/rows; staff can read
 * for review. Files are viewed through short-lived signed URLs only —
 * there is no public URL for an ID/CV. Review decisions go through the
 * staff-only `decide_teacher_verification` RPC (reject needs a reason,
 * audit-logged, teacher notified in-app + Telegram).
 */
import { supabase } from './supabase'
import type { Teacher } from './teachers'

export type DocType =
  | 'id_front'
  | 'id_back'
  | 'selfie_id'
  | 'cv'
  | 'certificate'
  | 'other'

export const REQUIRED_DOC_TYPES: DocType[] = [
  'id_front',
  'id_back',
  'selfie_id',
  'cv',
]

export const MAX_DOC_BYTES = 10 * 1024 * 1024
export const ACCEPTED_DOC_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export interface TeacherDocument {
  id: string
  teacherId: string
  docType: DocType
  storagePath: string
  fileName: string
  mimeType: string
  sizeBytes: number
  status: 'uploaded' | 'accepted'
  createdAt: string
  updatedAt: string
}

interface DocRow {
  id: string
  teacher_id: string
  doc_type: string
  storage_path: string
  file_name: string
  mime_type: string
  size_bytes: number
  status: string
  created_at: string
  updated_at: string
}

function fromRow(row: DocRow): TeacherDocument {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    docType: row.doc_type as DocType,
    storagePath: row.storage_path,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    status: row.status === 'accepted' ? 'accepted' : 'uploaded',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

const BUCKET = 'teacher-documents'

/** Own documents (teacher) — RLS also lets staff read all via fetchAllDocuments. */
export async function fetchOwnDocuments(): Promise<{
  documents: TeacherDocument[]
  error: string | null
}> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { documents: [], error: 'Sign in first.' }
  const { data, error } = await supabase
    .from('teacher_documents')
    .select('*')
    .eq('teacher_id', auth.user.id)
    .order('created_at', { ascending: true })
  if (error) return { documents: [], error: error.message }
  return { documents: (data as DocRow[]).map(fromRow), error: null }
}

/** All documents for the admin review page (staff RLS). */
export async function fetchAllDocuments(): Promise<{
  documents: TeacherDocument[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('teacher_documents')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(1000)
  if (error) return { documents: [], error: error.message }
  return { documents: (data as DocRow[]).map(fromRow), error: null }
}

function extensionFor(file: File): string {
  if (file.type === 'application/pdf') return 'pdf'
  if (file.type === 'image/png') return 'png'
  if (file.type === 'image/webp') return 'webp'
  return 'jpg'
}

/**
 * Upload (or replace) one document. Singleton slots (ID front/back,
 * selfie, CV) replace the existing row and delete the old file;
 * certificates/other add a new row. Replacing after rejection resubmits
 * automatically in the database; changing documents while verified
 * sends the teacher back to pending re-review.
 */
export async function uploadTeacherDocument(
  docType: DocType,
  file: File,
  existing?: TeacherDocument | null
): Promise<{ document: TeacherDocument | null; error: string | null }> {
  if (!(ACCEPTED_DOC_MIMES as readonly string[]).includes(file.type)) {
    return {
      document: null,
      error: 'Use a PDF, JPG, PNG or WebP file.',
    }
  }
  if (file.size <= 0 || file.size > MAX_DOC_BYTES) {
    return { document: null, error: 'File must be 10 MB or smaller.' }
  }
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { document: null, error: 'Sign in first.' }

  const path = `${auth.user.id}/${docType}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${extensionFor(file)}`
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false })
  if (uploadError) return { document: null, error: uploadError.message }

  const payload = {
    teacher_id: auth.user.id,
    doc_type: docType,
    storage_path: path,
    file_name: file.name.slice(0, 255),
    mime_type: file.type,
    size_bytes: file.size,
    status: 'uploaded',
  }
  const query = existing
    ? supabase
        .from('teacher_documents')
        .update(payload)
        .eq('id', existing.id)
        .select('*')
        .single()
    : supabase.from('teacher_documents').insert(payload).select('*').single()
  const { data, error } = await query
  if (error) {
    await supabase.storage.from(BUCKET).remove([path])
    return { document: null, error: error.message }
  }
  if (existing && existing.storagePath !== path) {
    await supabase.storage.from(BUCKET).remove([existing.storagePath])
  }
  return { document: fromRow(data as DocRow), error: null }
}

export async function deleteTeacherDocument(
  doc: TeacherDocument
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('teacher_documents')
    .delete()
    .eq('id', doc.id)
  if (error) return { error: error.message }
  await supabase.storage.from(BUCKET).remove([doc.storagePath])
  return { error: null }
}

/** Short-lived signed URL for viewing a private document (5 minutes). */
export async function signedDocumentUrl(
  doc: TeacherDocument
): Promise<{ url: string | null; error: string | null }> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.storagePath, 300)
  if (error) return { url: null, error: error.message }
  return { url: data.signedUrl, error: null }
}

export async function submitTeacherVerification(): Promise<{
  error: string | null
}> {
  const { error } = await supabase.rpc('submit_teacher_verification')
  return { error: error ? error.message : null }
}

export async function decideTeacherVerification(
  teacherUserId: string,
  approve: boolean,
  reason?: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('decide_teacher_verification', {
    p_teacher_id: teacherUserId,
    p_approve: approve,
    p_reason: reason?.trim() ? reason.trim() : null,
  })
  return { error: error ? error.message : null }
}

export interface ChecklistItem {
  key: string
  done: boolean
}

/** Profile + document completeness, mirroring the submit RPC checks. */
export function verificationChecklist(
  teacher: Teacher | null,
  documents: TeacherDocument[]
): ChecklistItem[] {
  const has = (type: DocType) => documents.some((d) => d.docType === type)
  return [
    { key: 'profile', done: Boolean(teacher) },
    { key: 'subjects', done: (teacher?.subjects.length ?? 0) > 0 },
    { key: 'grades', done: Boolean(teacher?.grades.trim()) },
    { key: 'bio', done: (teacher?.bio.trim().length ?? 0) >= 20 },
    { key: 'area', done: Boolean(teacher?.area.trim()) },
    {
      key: 'format',
      done: Boolean(teacher && (teacher.online || teacher.inPerson)),
    },
    {
      key: 'price',
      done: Boolean(teacher && teacher.priceEtb >= 0 && teacher.priceType),
    },
    { key: 'id_front', done: has('id_front') },
    { key: 'id_back', done: has('id_back') },
    { key: 'selfie_id', done: has('selfie_id') },
    { key: 'cv', done: has('cv') },
  ]
}

export function completionPercent(items: ChecklistItem[]): number {
  if (items.length === 0) return 0
  return Math.round(
    (items.filter((i) => i.done).length / items.length) * 100
  )
}
