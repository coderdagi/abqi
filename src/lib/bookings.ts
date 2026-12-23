/**
 * Real booking data — backed by `public.bookings` in Supabase. RLS: a parent
 * sees and manages their own bookings, a teacher sees and updates bookings
 * assigned to them, and admin/owner accounts can read and update all of
 * them (needed for the payment-verification step). Replaces the sample
 * `bookings` array in `src/lib/db.ts`.
 *
 * `rated` / `rated_at` below are a read-only cache kept in sync by a
 * database trigger (`reviews_sync_booking_rated`) whenever a real row is
 * written to `public.reviews` — see `src/lib/reviews.ts` for the actual
 * rating + comment submission flow. There is no direct write path for
 * these two columns from the client any more.
 */
import { supabase } from './supabase'
import {
  consentNoteLine,
  TERMS_VERSION,
  type BookingAudience,
} from './consent'

export type { BookingAudience }

/** Explicit columns — never select('*') on bookings. */
const BOOKING_COLUMNS =
  'id, parent_id, child_id, child_name, teacher_id, teacher_name, subject, booking_date, booking_time, format, area, price_etb, status, note, reject_reason, class_link, attended, notes, homework, rated, dispute_opened, created_at'

export type BookingFormat = 'Online' | 'In person'

export type BookingStatus =
  | 'requested'
  | 'accepted'
  | 'awaiting_verification'
  | 'confirmed'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'refunded'

export interface Booking {
  id: string
  parentId: string
  /** Null for adult self-bookings (Phase 3). */
  childId: string | null
  bookingFor: BookingAudience
  childName: string
  teacherId: string | null
  teacherName: string
  subject: string
  date: string // ISO date, e.g. '2026-12-24'
  time: string
  format: BookingFormat
  area: string
  priceEtb: number
  status: BookingStatus
  note: string
  rejectReason: string
  classLink: string
  attended: boolean | null
  notes: string
  homework: string
  rated: number
  disputeOpened: boolean
  createdAt: string
}

export interface BookingInput {
  /** Null when an adult learner/trainee books for themselves. */
  childId: string | null
  /** Learner display name: the child's name, or the adult's own name. */
  childName: string
  bookingFor?: BookingAudience
  teacherId: string | null
  teacherName: string
  subject: string
  date: string
  time: string
  format: BookingFormat
  area: string
  priceEtb: number
  note?: string
}

interface BookingRow {
  id: string
  parent_id: string
  child_id: string | null
  child_name: string | null
  booking_for?: BookingAudience | null
  teacher_id: string | null
  teacher_name: string
  subject: string
  booking_date: string
  booking_time: string
  format: BookingFormat
  area: string | null
  price_etb: number
  status: BookingStatus
  note: string | null
  reject_reason: string | null
  class_link: string | null
  attended: boolean | null
  notes: string | null
  homework: string | null
  rated: number
  dispute_opened: boolean
  created_at: string
}

function fromRow(row: BookingRow): Booking {
  return {
    id: row.id,
    parentId: row.parent_id,
    childId: row.child_id,
    bookingFor: row.booking_for ?? (row.child_id ? 'child' : 'self'),
    childName: row.child_name ?? '',
    teacherId: row.teacher_id,
    teacherName: row.teacher_name,
    subject: row.subject,
    date: row.booking_date,
    time: row.booking_time,
    format: row.format,
    area: row.area ?? '',
    priceEtb: row.price_etb,
    status: row.status,
    note: row.note ?? '',
    rejectReason: row.reject_reason ?? '',
    classLink: row.class_link ?? '',
    attended: row.attended,
    notes: row.notes ?? '',
    homework: row.homework ?? '',
    rated: row.rated,
    disputeOpened: row.dispute_opened,
    createdAt: row.created_at,
  }
}

/**
 * Loads every booking the signed-in user can see: a parent's own bookings,
 * a teacher's assigned bookings, or — for admin/owner — every booking.
 * RLS already scopes this; this is a single query for all three roles.
 */
export async function fetchMyBookings(): Promise<{
  bookings: Booking[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_COLUMNS)
    .order('created_at', { ascending: false })
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load bookings:', error.message)
    return { bookings: [], error: error.message }
  }
  return { bookings: (data as BookingRow[]).map(fromRow), error: null }
}

export async function createBooking(
  input: BookingInput
): Promise<{ booking: Booking | null; error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { booking: null, error: 'You must be signed in.' }
  const bookingFor: BookingAudience =
    input.bookingFor ?? (input.childId ? 'child' : 'self')
  const note = [input.note?.trim(), consentNoteLine(bookingFor)]
    .filter(Boolean)
    .join('\n')
  const base = {
    parent_id: auth.user.id,
    child_id: input.childId,
    child_name: input.childName,
    teacher_id: input.teacherId,
    teacher_name: input.teacherName,
    subject: input.subject,
    booking_date: input.date,
    booking_time: input.time,
    format: input.format,
    area: input.area,
    price_etb: input.priceEtb,
    note,
  }
  // Preferred shape once the Phase 3 migration is applied (booking_for +
  // recorded consent). Until then, fall back to the base shape — the
  // consent note line above still records the confirmation. A self-booking
  // additionally needs child_id to be nullable (same migration); before it
  // is applied the database will reject child_id = null and that error is
  // surfaced honestly instead of inventing a child profile.
  const extended = {
    ...base,
    booking_for: bookingFor,
    consent_version: TERMS_VERSION,
    consent_accepted_at: new Date().toISOString(),
  }
  let { data, error } = await supabase
    .from('bookings')
    .insert(extended)
    .select(BOOKING_COLUMNS)
    .single()
  if (
    error &&
    /booking_for|consent_|schema cache|column/i.test(error.message)
  ) {
    ;({ data, error } = await supabase
      .from('bookings')
      .insert(base)
      .select(BOOKING_COLUMNS)
      .single())
  }
  if (error) return { booking: null, error: error.message }
  return { booking: fromRow(data as BookingRow), error: null }
}

export async function openBookingDispute(
  id: string
): Promise<{ booking: Booking | null; error: string | null }> {
  const { data, error } = await supabase
    .from('bookings')
    .update({ dispute_opened: true })
    .eq('id', id)
    .select(BOOKING_COLUMNS)
    .single()
  if (error) return { booking: null, error: error.message }
  return { booking: fromRow(data as BookingRow), error: null }
}

export async function updateBookingStatus(
  id: string,
  status: BookingStatus,
  rejectReason?: string,
  paymentReference?: { reference: string; existingNote: string }
): Promise<{ booking: Booking | null; error: string | null }> {
  // Interim: there is no dedicated payment-reference column yet, so the
  // transaction reference is appended to the booking note (replacing any
  // earlier reference line) where the admin payment queue can read it.
  const note =
    paymentReference === undefined
      ? undefined
      : [
          ...paymentReference.existingNote
            .split('\n')
            .filter((line) => !line.startsWith('Payment reference:')),
          `Payment reference: ${paymentReference.reference.trim()}`,
        ]
          .filter(Boolean)
          .join('\n')
  const { data, error } = await supabase
    .from('bookings')
    .update({
      status,
      ...(rejectReason !== undefined ? { reject_reason: rejectReason } : {}),
      ...(note !== undefined ? { note } : {}),
    })
    .eq('id', id)
    .select(BOOKING_COLUMNS)
    .single()
  if (error) return { booking: null, error: error.message }
  return { booking: fromRow(data as BookingRow), error: null }
}
