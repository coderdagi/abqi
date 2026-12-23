/**
 * Trust loop data layer — teacher verification, safety reports/blocks and
 * payment receipts, backed by the Phase 2 Supabase tables
 * (`teacher_verifications`, `safety_reports`, `payment_receipts`,
 * `user_blocks`) and private storage buckets. See
 * `supabase/migrations/20261223120100_trust_loop_tables_storage.sql`.
 *
 * Those migrations are NOT applied to production yet, so every function
 * here feature-detects a missing table/bucket and reports
 * `unavailable: true` instead of throwing or pretending success. Callers
 * must then fall back to the honest PR #2 states (pre-filled email to
 * help@abqi.et, reference-only payment, "not open yet") and must never
 * toast "submitted/received" unless a result here says `ok: true`.
 */
import type { BookingStatus } from './bookings'
import { supabase } from './supabase'

export const PAYMENT_RECEIPTS_BUCKET = 'payment-receipts'
export const VERIFICATION_DOCUMENTS_BUCKET = 'verification-documents'
export const MAX_TRUST_FILE_BYTES = 5 * 1024 * 1024

export type TrustResult<T> =
  | { ok: true; data: T }
  | { ok: false; unavailable: boolean; error: string }

function fail<T>(error: string, unavailable = false): TrustResult<T> {
  return { ok: false, unavailable, error }
}

/**
 * True when a Supabase/PostgREST/Storage error means "the Phase 2 backend
 * objects do not exist yet" (migration not applied), as opposed to a real
 * failure the user should see. Pure + unit-tested.
 */
export function isMissingBackendError(error: {
  code?: string | null
  message?: string | null
  status?: number | null
  statusCode?: string | number | null
}): boolean {
  const code = error.code ?? ''
  // 42P01 undefined_table, 42703 undefined_column (partial migration),
  // PGRST205 table not in schema cache, PGRST204 column not in cache.
  if (['42P01', '42703', 'PGRST205', 'PGRST204'].includes(code)) return true
  const message = (error.message ?? '').toLowerCase()
  if (
    message.includes('does not exist') ||
    message.includes('could not find the table') ||
    message.includes('could not find the') ||
    message.includes('schema cache') ||
    message.includes('bucket not found')
  ) {
    return true
  }
  const status = error.status ?? Number(error.statusCode ?? 0)
  return status === 404 && message.includes('bucket')
}

function fromSupabaseError<T>(error: {
  code?: string
  message: string
}): TrustResult<T> {
  return fail(error.message, isMissingBackendError(error))
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

// ---------------------------------------------------------------------------
// Pure state machines (mirrored by DB triggers; unit-tested here)
// ---------------------------------------------------------------------------

export type BookingActor = 'parent' | 'teacher' | 'staff'

const BOOKING_TRANSITIONS: Record<
  BookingActor,
  Partial<Record<BookingStatus, readonly BookingStatus[]>>
> = {
  parent: {
    requested: ['cancelled'],
    accepted: ['awaiting_verification', 'cancelled'],
    awaiting_verification: ['cancelled'],
    confirmed: ['cancelled'],
  },
  teacher: {
    requested: ['accepted', 'declined'],
    accepted: ['declined'],
    confirmed: ['completed'],
  },
  staff: {
    requested: ['accepted', 'declined', 'cancelled'],
    accepted: ['awaiting_verification', 'declined', 'cancelled'],
    awaiting_verification: ['confirmed', 'accepted', 'cancelled'],
    confirmed: ['completed', 'cancelled', 'refunded'],
    completed: ['refunded'],
  },
}

export function canTransitionBooking(
  from: BookingStatus,
  to: BookingStatus,
  actor: BookingActor
): boolean {
  if (from === to) return true
  return (BOOKING_TRANSITIONS[actor][from] ?? []).includes(to)
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected'
export type PaymentReceiptStatus = 'pending' | 'approved' | 'rejected'
export type SafetyReportStatus = 'new' | 'triaging' | 'resolved' | 'dismissed'
export type SafetyReportKind = 'safety' | 'problem' | 'feedback'

/** Only staff decide, and only from pending — a decision is final. */
export function canDecideVerification(
  from: VerificationStatus,
  to: VerificationStatus
): boolean {
  return from === 'pending' && (to === 'approved' || to === 'rejected')
}

export function canDecidePaymentReceipt(
  from: PaymentReceiptStatus,
  to: PaymentReceiptStatus
): boolean {
  return from === 'pending' && (to === 'approved' || to === 'rejected')
}

const SAFETY_TRANSITIONS: Record<SafetyReportStatus, readonly SafetyReportStatus[]> =
  {
    new: ['triaging', 'resolved', 'dismissed'],
    triaging: ['resolved', 'dismissed'],
    resolved: [],
    dismissed: [],
  }

export function canTransitionSafetyReport(
  from: SafetyReportStatus,
  to: SafetyReportStatus
): boolean {
  return SAFETY_TRANSITIONS[from].includes(to)
}

// ---------------------------------------------------------------------------
// Shared upload helper
// ---------------------------------------------------------------------------

async function uploadTrustFile(
  bucket: string,
  userId: string,
  file: File
): Promise<TrustResult<string>> {
  if (file.size > MAX_TRUST_FILE_BYTES) {
    return fail('File must be 5 MB or smaller.')
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)
  const path = `${userId}/${Date.now()}-${safeName}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  })
  if (error) return fromSupabaseError(error)
  return { ok: true, data: path }
}

export async function signedTrustFileUrl(
  bucket: string,
  path: string
): Promise<TrustResult<string>> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 3600)
  if (error) return fromSupabaseError(error)
  return { ok: true, data: data.signedUrl }
}

async function requireUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

// ---------------------------------------------------------------------------
// Safety reports + blocks
// ---------------------------------------------------------------------------

export interface SafetyReport {
  id: string
  reporterId: string
  reportedUserId: string | null
  bookingId: string | null
  kind: SafetyReportKind
  message: string
  status: SafetyReportStatus
  assignedTo: string | null
  resolutionNote: string | null
  createdAt: string
}

interface SafetyReportRow {
  id: string
  reporter_id: string
  reported_user_id: string | null
  booking_id: string | null
  kind: SafetyReportKind
  message: string
  status: SafetyReportStatus
  assigned_to: string | null
  resolution_note: string | null
  created_at: string
}

function safetyFromRow(row: SafetyReportRow): SafetyReport {
  return {
    id: row.id,
    reporterId: row.reporter_id,
    reportedUserId: row.reported_user_id,
    bookingId: row.booking_id,
    kind: row.kind,
    message: row.message,
    status: row.status,
    assignedTo: row.assigned_to,
    resolutionNote: row.resolution_note,
    createdAt: row.created_at,
  }
}

export async function submitSafetyReport(input: {
  kind: SafetyReportKind
  message: string
  reportedUserId?: string | null
  bookingId?: string | null
}): Promise<TrustResult<SafetyReport>> {
  const userId = await requireUserId()
  if (!userId) return fail('You must be signed in to send a report.')
  const message = input.message.trim()
  if (message.length < 10) {
    return fail('Tell us a little more (at least 10 characters).')
  }
  const { data, error } = await supabase
    .from('safety_reports')
    .insert({
      reporter_id: userId,
      reported_user_id: isUuid(input.reportedUserId)
        ? input.reportedUserId
        : null,
      booking_id: isUuid(input.bookingId) ? input.bookingId : null,
      kind: input.kind,
      message,
    })
    .select('*')
    .single()
  if (error) return fromSupabaseError(error)
  return { ok: true, data: safetyFromRow(data as SafetyReportRow) }
}

/** Staff inbox (RLS returns only own reports for non-staff). */
export async function fetchSafetyReports(): Promise<
  TrustResult<SafetyReport[]>
> {
  const { data, error } = await supabase
    .from('safety_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return fromSupabaseError(error)
  return { ok: true, data: (data as SafetyReportRow[]).map(safetyFromRow) }
}

export async function updateSafetyReportStatus(
  id: string,
  status: SafetyReportStatus,
  resolutionNote?: string
): Promise<TrustResult<SafetyReport>> {
  const { data, error } = await supabase
    .from('safety_reports')
    .update({
      status,
      ...(resolutionNote !== undefined
        ? { resolution_note: resolutionNote }
        : {}),
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) return fromSupabaseError(error)
  return { ok: true, data: safetyFromRow(data as SafetyReportRow) }
}

export async function blockUser(
  blockedUserId: string,
  reason?: string
): Promise<TrustResult<true>> {
  const userId = await requireUserId()
  if (!userId) return fail('You must be signed in to block someone.')
  if (!isUuid(blockedUserId)) {
    return fail('This profile cannot be blocked yet.', true)
  }
  if (blockedUserId === userId) return fail('You cannot block yourself.')
  const { error } = await supabase.from('user_blocks').upsert(
    { blocker_id: userId, blocked_id: blockedUserId, reason: reason ?? null },
    { onConflict: 'blocker_id,blocked_id' }
  )
  if (error) return fromSupabaseError(error)
  return { ok: true, data: true }
}

export async function fetchMyBlockedUserIds(): Promise<TrustResult<string[]>> {
  const userId = await requireUserId()
  if (!userId) return fail('You must be signed in.')
  const { data, error } = await supabase
    .from('user_blocks')
    .select('blocked_id')
    .eq('blocker_id', userId)
  if (error) return fromSupabaseError(error)
  return {
    ok: true,
    data: (data as { blocked_id: string }[]).map((row) => row.blocked_id),
  }
}

// ---------------------------------------------------------------------------
// Teacher verification
// ---------------------------------------------------------------------------

export interface TeacherVerification {
  id: string
  teacherId: string
  documentPath: string | null
  credentialPath: string | null
  examScore: number | null
  subjects: string[]
  availability: string[]
  status: VerificationStatus
  reviewerId: string | null
  reviewNote: string | null
  submittedAt: string
  reviewedAt: string | null
}

interface TeacherVerificationRow {
  id: string
  teacher_id: string
  document_path: string | null
  credential_path: string | null
  exam_score: number | null
  subjects: string[] | null
  availability: string[] | null
  status: VerificationStatus
  reviewer_id: string | null
  review_note: string | null
  submitted_at: string
  reviewed_at: string | null
}

function verificationFromRow(row: TeacherVerificationRow): TeacherVerification {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    documentPath: row.document_path,
    credentialPath: row.credential_path,
    examScore: row.exam_score,
    subjects: row.subjects ?? [],
    availability: row.availability ?? [],
    status: row.status,
    reviewerId: row.reviewer_id,
    reviewNote: row.review_note,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
  }
}

/**
 * Uploads ID + credential to the private bucket, then inserts the
 * application row. Success means both uploads AND the row are confirmed;
 * any failure (including a missing bucket/table) is reported honestly so
 * the caller can show the email fallback instead of a fake submission.
 */
export async function submitTeacherVerification(input: {
  idFile: File
  credentialFile: File
  examScore: number | null
  subjects: string[]
  availability: string[]
}): Promise<TrustResult<TeacherVerification>> {
  const userId = await requireUserId()
  if (!userId) return fail('You must be signed in to apply for verification.')

  const document = await uploadTrustFile(
    VERIFICATION_DOCUMENTS_BUCKET,
    userId,
    input.idFile
  )
  if (!document.ok) return document
  const credential = await uploadTrustFile(
    VERIFICATION_DOCUMENTS_BUCKET,
    userId,
    input.credentialFile
  )
  if (!credential.ok) return credential

  const { data, error } = await supabase
    .from('teacher_verifications')
    .insert({
      teacher_id: userId,
      document_path: document.data,
      credential_path: credential.data,
      exam_score: input.examScore,
      subjects: input.subjects,
      availability: input.availability,
      status: 'pending',
    })
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') {
      return fail(
        'You already have a verification application awaiting review.'
      )
    }
    return fromSupabaseError(error)
  }
  return { ok: true, data: verificationFromRow(data as TeacherVerificationRow) }
}

export async function fetchMyVerification(): Promise<
  TrustResult<TeacherVerification | null>
> {
  const userId = await requireUserId()
  if (!userId) return fail('You must be signed in.')
  const { data, error } = await supabase
    .from('teacher_verifications')
    .select('*')
    .eq('teacher_id', userId)
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) return fromSupabaseError(error)
  return {
    ok: true,
    data: data ? verificationFromRow(data as TeacherVerificationRow) : null,
  }
}

/** Staff queue (RLS returns only own rows for non-staff). */
export async function fetchVerificationQueue(): Promise<
  TrustResult<TeacherVerification[]>
> {
  const { data, error } = await supabase
    .from('teacher_verifications')
    .select('*')
    .order('submitted_at', { ascending: true })
    .limit(200)
  if (error) return fromSupabaseError(error)
  return {
    ok: true,
    data: (data as TeacherVerificationRow[]).map(verificationFromRow),
  }
}

export async function decideTeacherVerification(
  id: string,
  decision: 'approved' | 'rejected',
  reviewNote?: string
): Promise<TrustResult<TeacherVerification>> {
  const { data, error } = await supabase
    .from('teacher_verifications')
    .update({ status: decision, review_note: reviewNote ?? null })
    .eq('id', id)
    .eq('status', 'pending')
    .select('*')
    .single()
  if (error) return fromSupabaseError(error)
  const verification = verificationFromRow(data as TeacherVerificationRow)
  if (decision === 'approved') {
    // The DB trigger flips teachers.verified; this belt-and-braces update
    // covers a partially applied migration. A failure here is surfaced,
    // not hidden, because the badge is the point of the approval.
    const { error: badgeError } = await supabase
      .from('teachers')
      .update({ verified: true })
      .eq('user_id', verification.teacherId)
    if (badgeError) {
      return fail(
        `Application approved, but the Verified badge could not be set: ${badgeError.message}`
      )
    }
  }
  return { ok: true, data: verification }
}

// ---------------------------------------------------------------------------
// Payment receipts
// ---------------------------------------------------------------------------

export type PaymentReceiptMethod = 'telebirr' | 'cbe' | 'other'

export interface PaymentReceipt {
  id: string
  bookingId: string
  payerId: string
  method: PaymentReceiptMethod
  amountEtb: number
  txnReference: string
  storagePath: string | null
  status: PaymentReceiptStatus
  reviewerId: string | null
  reviewNote: string | null
  createdAt: string
}

interface PaymentReceiptRow {
  id: string
  booking_id: string
  payer_id: string
  method: PaymentReceiptMethod
  amount_etb: number
  txn_reference: string
  storage_path: string | null
  status: PaymentReceiptStatus
  reviewer_id: string | null
  review_note: string | null
  created_at: string
}

function receiptFromRow(row: PaymentReceiptRow): PaymentReceipt {
  return {
    id: row.id,
    bookingId: row.booking_id,
    payerId: row.payer_id,
    method: row.method,
    amountEtb: row.amount_etb,
    txnReference: row.txn_reference,
    storagePath: row.storage_path,
    status: row.status,
    reviewerId: row.reviewer_id,
    reviewNote: row.review_note,
    createdAt: row.created_at,
  }
}

/**
 * Uploads the receipt file (when given) and inserts the receipt row.
 * The unique transaction reference is enforced by the database; a
 * duplicate is reported as such, never silently accepted.
 */
export async function submitPaymentReceipt(input: {
  bookingId: string
  method: PaymentReceiptMethod
  amountEtb: number
  txnReference: string
  file?: File | null
}): Promise<TrustResult<PaymentReceipt>> {
  const userId = await requireUserId()
  if (!userId) return fail('You must be signed in to submit a receipt.')
  const reference = input.txnReference.trim()
  if (reference.length < 4) {
    return fail('Enter the transaction reference from your payment confirmation.')
  }

  let storagePath: string | null = null
  if (input.file) {
    const uploaded = await uploadTrustFile(
      PAYMENT_RECEIPTS_BUCKET,
      userId,
      input.file
    )
    if (!uploaded.ok) return uploaded
    storagePath = uploaded.data
  }

  const { data, error } = await supabase
    .from('payment_receipts')
    .insert({
      booking_id: input.bookingId,
      payer_id: userId,
      method: input.method,
      amount_etb: input.amountEtb,
      txn_reference: reference,
      storage_path: storagePath,
      status: 'pending',
    })
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') {
      return fail(
        'That transaction reference has already been submitted. A reference can only be used once — contact help@abqi.et if this is a mistake.'
      )
    }
    return fromSupabaseError(error)
  }
  return { ok: true, data: receiptFromRow(data as PaymentReceiptRow) }
}

/** Staff matching queue (RLS returns only own receipts for non-staff). */
export async function fetchPaymentReceipts(
  status: PaymentReceiptStatus = 'pending'
): Promise<TrustResult<PaymentReceipt[]>> {
  const { data, error } = await supabase
    .from('payment_receipts')
    .select('*')
    .eq('status', status)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) return fromSupabaseError(error)
  return { ok: true, data: (data as PaymentReceiptRow[]).map(receiptFromRow) }
}

export async function decidePaymentReceipt(
  id: string,
  decision: 'approved' | 'rejected',
  reviewNote?: string
): Promise<TrustResult<PaymentReceipt>> {
  const { data, error } = await supabase
    .from('payment_receipts')
    .update({ status: decision, review_note: reviewNote ?? null })
    .eq('id', id)
    .eq('status', 'pending')
    .select('*')
    .single()
  if (error) return fromSupabaseError(error)
  return { ok: true, data: receiptFromRow(data as PaymentReceiptRow) }
}
