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
import {
  customAddressFromRow,
  customAddressToRow,
  type CustomAddress,
} from './custom-address'
import { normalizePriceType, type PriceType } from './pricing'
import { supabase } from './supabase'

export type { CustomAddress }
export type { PriceType }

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
  childId: string | null
  childName: string
  teacherId: string | null
  teacherName: string
  subject: string
  date: string // ISO date, e.g. '2026-12-24'
  time: string
  format: BookingFormat
  area: string
  priceEtb: number
  unitPriceEtb: number
  priceType: PriceType
  priceQuantity: number
  adId: string | null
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
  paymentReference: string
  paymentMethod: string
  paymentStatus: 'unpaid' | 'pending' | 'approved' | 'rejected'
  paymentSubmittedAt: string | null
  paymentRejectReason: string
  meetingAddress: string
  /** Exact custom address (parties + staff only via bookings RLS). */
  customAddress: CustomAddress | null
}

export interface BookingInput {
  /** Null when a student/learner books for themselves; required for parents. */
  childId: string | null
  childName: string
  teacherId: string | null
  teacherName: string
  subject: string
  date: string
  time: string
  format: BookingFormat
  area: string
  priceEtb: number
  unitPriceEtb?: number
  priceType?: PriceType
  priceQuantity?: number
  adId?: string | null
  note?: string
  /** Set when the student/parent chose "Other / custom address". */
  customAddress?: CustomAddress | null
}

interface BookingRow {
  id: string
  parent_id: string
  child_id: string | null
  child_name: string
  teacher_id: string | null
  teacher_name: string
  subject: string
  booking_date: string
  booking_time: string
  format: BookingFormat
  area: string | null
  price_etb: number
  unit_price_etb: number | null
  price_type: string | null
  price_quantity: number | string | null
  ad_id: string | null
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
  payment_reference: string | null
  payment_method: string | null
  payment_status: 'unpaid' | 'pending' | 'approved' | 'rejected' | null
  payment_submitted_at: string | null
  payment_reject_reason: string | null
  meeting_address: string | null
  custom_city: string | null
  custom_sub_city: string | null
  custom_kebele: string | null
  custom_landmark: string | null
}

function fromRow(row: BookingRow): Booking {
  return {
    id: row.id,
    parentId: row.parent_id,
    childId: row.child_id ?? null,
    childName: row.child_name,
    teacherId: row.teacher_id,
    teacherName: row.teacher_name,
    subject: row.subject,
    date: row.booking_date,
    time: row.booking_time,
    format: row.format,
    area: row.area ?? '',
    priceEtb: row.price_etb,
    unitPriceEtb: row.unit_price_etb ?? row.price_etb,
    priceType: normalizePriceType(row.price_type),
    priceQuantity: Number(row.price_quantity ?? 1),
    adId: row.ad_id ?? null,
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
    paymentReference: row.payment_reference ?? '',
    paymentMethod: row.payment_method ?? '',
    paymentStatus: row.payment_status ?? 'unpaid',
    paymentSubmittedAt: row.payment_submitted_at,
    paymentRejectReason: row.payment_reject_reason ?? '',
    meetingAddress: row.meeting_address ?? '',
    customAddress: customAddressFromRow({
      city: row.custom_city,
      sub_city: row.custom_sub_city,
      kebele: row.custom_kebele,
      landmark: row.custom_landmark,
    }),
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
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    if (import.meta.env.DEV)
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
  const { data, error } = await supabase
    .from('bookings')
    .insert({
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
      unit_price_etb: input.unitPriceEtb ?? input.priceEtb,
      price_type: input.priceType ?? 'lesson',
      price_quantity: input.priceQuantity ?? 1,
      ad_id: input.adId ?? null,
      note: input.note ?? null,
      ...(input.customAddress
        ? (() => {
            const row = customAddressToRow(input.customAddress)
            return {
              custom_city: row.city,
              custom_sub_city: row.sub_city,
              custom_kebele: row.kebele,
              custom_landmark: row.landmark,
            }
          })()
        : {}),
    })
    .select('*')
    .single()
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
    .select('*')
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
    .select('*')
    .single()
  if (error) return { booking: null, error: error.message }
  return { booking: fromRow(data as BookingRow), error: null }
}

/**
 * Parent/student submits a Telebirr/CBE transaction reference.
 * This only sets the payment to PENDING (awaiting_verification).
 * It can never confirm the booking: a database trigger blocks any
 * non-staff path to confirmed/approved. Only admin/owner approves
 * manually in /admin/payments via decidePayment().
 */
export async function submitPaymentReference(
  id: string,
  reference: string,
  method: 'telebirr' | 'cbe'
): Promise<{ booking: Booking | null; error: string | null }> {
  const { data, error } = await supabase
    .from('bookings')
    .update({
      status: 'awaiting_verification',
      payment_status: 'pending',
      payment_reference: reference.trim(),
      payment_method: method,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) return { booking: null, error: error.message }
  return { booking: fromRow(data as BookingRow), error: null }
}

/**
 * Admin/owner ONLY: manually approve or reject a pending payment.
 * Server-side RPC checks the caller is admin/owner, requires a reason
 * on reject, confirms the booking only on approve, and writes an
 * audit-log row (who/when). There is no auto-approve path.
 */
export async function decidePayment(
  id: string,
  approve: boolean,
  reason?: string
): Promise<{ booking: Booking | null; error: string | null }> {
  const { data, error } = await supabase.rpc('decide_payment', {
    p_booking_id: id,
    p_approve: approve,
    p_reason: reason?.trim() ? reason.trim() : null,
  })
  if (error) return { booking: null, error: error.message }
  return { booking: fromRow(data as BookingRow), error: null }
}
