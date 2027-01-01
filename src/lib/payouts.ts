/**
 * Teacher earnings + payouts + in-person travel support — backed by
 * `public.teacher_payouts` and `public.travel_requests` in Supabase.
 *
 * Earnings count only payments admin approved manually (bookings +
 * course enrolments). No commission is deducted in the app. A teacher
 * requests a payout up to their available balance; admin/owner sends
 * the money outside the app, then marks it paid with the transfer
 * reference (or rejects with a reason). Nobody decides their own
 * payout/travel request — blocked in the database, audit-logged.
 */
import { supabase } from './supabase'

export interface Earnings {
  approvedBookingsEtb: number
  approvedCoursesEtb: number
  totalEarnedEtb: number
  paidOutEtb: number
  pendingRequestsEtb: number
  availableEtb: number
}

export type PayoutStatus = 'requested' | 'paid' | 'rejected' | 'cancelled'

export interface Payout {
  id: string
  teacherId: string
  teacherName: string
  amountEtb: number
  method: 'telebirr' | 'cbe'
  accountName: string
  accountNumber: string
  status: PayoutStatus
  rejectReason: string
  paidReference: string
  decidedAt: string | null
  createdAt: string
}

export type TravelStatus =
  | 'pending_teacher'
  | 'pending_admin'
  | 'approved'
  | 'rejected'
  | 'declined'
  | 'paid'
  | 'cancelled'

export interface TravelRequest {
  id: string
  bookingId: string
  teacherId: string
  learnerId: string
  requestedBy: string
  fromArea: string
  toArea: string
  estimatedFareEtb: number
  approvedFareEtb: number | null
  note: string
  status: TravelStatus
  rejectReason: string
  paidReference: string
  createdAt: string
}

interface PayoutRow {
  id: string
  teacher_id: string
  amount_etb: number
  method: 'telebirr' | 'cbe'
  account_name: string
  account_number: string
  status: PayoutStatus
  reject_reason: string | null
  paid_reference: string | null
  decided_at: string | null
  created_at: string
}

interface TravelRow {
  id: string
  booking_id: string
  teacher_id: string
  learner_id: string
  requested_by: string
  from_area: string
  to_area: string
  estimated_fare_etb: number
  approved_fare_etb: number | null
  note: string
  status: TravelStatus
  reject_reason: string | null
  paid_reference: string | null
  created_at: string
}

function toTravel(row: TravelRow): TravelRequest {
  return {
    id: row.id,
    bookingId: row.booking_id,
    teacherId: row.teacher_id,
    learnerId: row.learner_id,
    requestedBy: row.requested_by,
    fromArea: row.from_area,
    toArea: row.to_area,
    estimatedFareEtb: row.estimated_fare_etb,
    approvedFareEtb: row.approved_fare_etb,
    note: row.note,
    status: row.status,
    rejectReason: row.reject_reason ?? '',
    paidReference: row.paid_reference ?? '',
    createdAt: row.created_at,
  }
}

export async function fetchEarnings(): Promise<{
  earnings: Earnings | null
  error: string | null
}> {
  const { data, error } = await supabase.rpc('teacher_earnings')
  if (error) return { earnings: null, error: error.message }
  const d = data as Record<string, number>
  return {
    earnings: {
      approvedBookingsEtb: d.approved_bookings_etb ?? 0,
      approvedCoursesEtb: d.approved_courses_etb ?? 0,
      totalEarnedEtb: d.total_earned_etb ?? 0,
      paidOutEtb: d.paid_out_etb ?? 0,
      pendingRequestsEtb: d.pending_requests_etb ?? 0,
      availableEtb: d.available_etb ?? 0,
    },
    error: null,
  }
}

/** Own payouts for a teacher; every payout for staff (RLS). */
export async function fetchPayouts(): Promise<{
  payouts: Payout[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('teacher_payouts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) return { payouts: [], error: error.message }
  const rows = data as PayoutRow[]
  const ids = [...new Set(rows.map((r) => r.teacher_id))]
  const names = new Map<string, string>()
  if (ids.length) {
    const { data: teachers } = await supabase
      .from('teachers')
      .select('user_id,name')
      .in('user_id', ids)
    for (const t of teachers ?? []) {
      names.set(t.user_id as string, (t.name as string) || 'Teacher')
    }
  }
  return {
    payouts: rows.map((row) => ({
      id: row.id,
      teacherId: row.teacher_id,
      teacherName: names.get(row.teacher_id) ?? 'Teacher',
      amountEtb: row.amount_etb,
      method: row.method,
      accountName: row.account_name,
      accountNumber: row.account_number,
      status: row.status,
      rejectReason: row.reject_reason ?? '',
      paidReference: row.paid_reference ?? '',
      decidedAt: row.decided_at,
      createdAt: row.created_at,
    })),
    error: null,
  }
}

export async function requestPayout(input: {
  amountEtb: number
  method: 'telebirr' | 'cbe'
  accountName: string
  accountNumber: string
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('request_payout', {
    p_amount_etb: input.amountEtb,
    p_method: input.method,
    p_account_name: input.accountName.trim(),
    p_account_number: input.accountNumber.trim(),
  })
  return { error: error?.message ?? null }
}

/** Admin/owner ONLY: mark paid (transfer reference) or reject (reason). */
export async function decidePayout(
  payoutId: string,
  paid: boolean,
  referenceOrReason: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('decide_payout', {
    p_payout_id: payoutId,
    p_paid: paid,
    p_reference_or_reason: referenceOrReason.trim(),
  })
  return { error: error?.message ?? null }
}

export async function cancelPayout(
  payoutId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('cancel_payout', {
    p_payout_id: payoutId,
  })
  return { error: error?.message ?? null }
}

/** Travel requests the signed-in user may see (parties or staff). */
export async function fetchTravelRequests(): Promise<{
  travel: TravelRequest[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('travel_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) return { travel: [], error: error.message }
  return { travel: (data as TravelRow[]).map(toTravel), error: null }
}

export async function requestTravel(input: {
  bookingId: string
  fromArea: string
  toArea: string
  estimatedFareEtb: number
  note: string
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('request_travel', {
    p_booking_id: input.bookingId,
    p_from_area: input.fromArea.trim(),
    p_to_area: input.toArea.trim(),
    p_estimated_fare_etb: input.estimatedFareEtb,
    p_note: input.note.trim(),
  })
  return { error: error?.message ?? null }
}

export async function respondTravel(
  travelId: string,
  accept: boolean,
  reason?: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('respond_travel', {
    p_travel_id: travelId,
    p_accept: accept,
    p_reason: reason?.trim() ? reason.trim() : null,
  })
  return { error: error?.message ?? null }
}

/** Admin/owner ONLY: approve fare (<= estimate) or reject with reason. */
export async function decideTravel(
  travelId: string,
  approve: boolean,
  approvedFareEtb: number | null,
  reason?: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('decide_travel', {
    p_travel_id: travelId,
    p_approve: approve,
    p_approved_fare_etb: approvedFareEtb,
    p_reason: reason?.trim() ? reason.trim() : null,
  })
  return { error: error?.message ?? null }
}

/** Admin/owner ONLY: mark approved travel fare paid with reference. */
export async function markTravelPaid(
  travelId: string,
  reference: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('mark_travel_paid', {
    p_travel_id: travelId,
    p_reference: reference.trim(),
  })
  return { error: error?.message ?? null }
}

export async function cancelTravel(
  travelId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('cancel_travel', {
    p_travel_id: travelId,
  })
  return { error: error?.message ?? null }
}
