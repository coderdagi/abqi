/**
 * In-person attendance + opt-in location sharing.
 * Teacher opens check-in per confirmed in-person booking (QR + 6-digit
 * code, stored hashed server-side). Student/parent scans or enters the
 * code -> pending with time -> teacher confirms. Location sharing is
 * opt-in only, participant-only, expires, no background tracking/history.
 */
import { supabase } from './supabase'

export interface LessonCheckin {
  sessionId: string
  code: string
  expiresAt: string
}

export async function createLessonCheckin(
  bookingId: string
): Promise<{ checkin: LessonCheckin | null; error: string | null }> {
  const { data, error } = await supabase.rpc('create_lesson_checkin', {
    p_booking_id: bookingId,
  })
  if (error) return { checkin: null, error: error.message }
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { checkin: null, error: 'Could not open check-in.' }
  return {
    checkin: {
      sessionId: row.session_id,
      code: row.code,
      expiresAt: row.expires_at,
    },
    error: null,
  }
}

export async function checkInWithCode(
  code: string,
  sessionId?: string
): Promise<{ status: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('check_in_with_code', {
    p_code: code.trim(),
    p_session_id: sessionId ?? null,
  })
  if (error) return { status: null, error: error.message }
  return { status: (data as { status?: string })?.status ?? 'pending', error: null }
}

export async function confirmAttendance(
  checkinId: string,
  confirm: boolean
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('confirm_attendance', {
    p_checkin_id: checkinId,
    p_confirm: confirm,
  })
  return { error: error?.message ?? null }
}

export interface AttendanceRow {
  checkinId: string
  bookingId: string
  subject: string
  childName: string
  teacherName: string
  bookingDate: string
  checkedInAt: string
  status: 'pending' | 'confirmed' | 'rejected'
  confirmedAt: string | null
}

export async function listAttendance(): Promise<{
  rows: AttendanceRow[]
  error: string | null
}> {
  const { data, error } = await supabase.rpc('list_attendance')
  if (error) return { rows: [], error: error.message }
  const rows = ((data as Record<string, unknown>[]) ?? []).map((r) => ({
    checkinId: r.checkin_id as string,
    bookingId: r.booking_id as string,
    subject: r.subject as string,
    childName: r.child_name as string,
    teacherName: r.teacher_name as string,
    bookingDate: r.booking_date as string,
    checkedInAt: r.checked_in_at as string,
    status: r.status as AttendanceRow['status'],
    confirmedAt: (r.confirmed_at as string | null) ?? null,
  }))
  return { rows, error: null }
}

export async function setMeetingAddress(
  bookingId: string,
  address: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('set_meeting_address', {
    p_booking_id: bookingId,
    p_address: address,
  })
  return { error: error?.message ?? null }
}

export interface LocationShare {
  bookingId: string
  sharerId: string
  latitude: number
  longitude: number
  accuracyM: number | null
  expiresAt: string
  updatedAt: string
}

export async function fetchLocationShares(
  bookingId: string
): Promise<LocationShare[]> {
  const { data, error } = await supabase
    .from('location_shares')
    .select('*')
    .eq('booking_id', bookingId)
  if (error || !data) return []
  return (data as Record<string, unknown>[])
    .filter((r) => r.latitude != null && r.longitude != null)
    .map((r) => ({
      bookingId: r.booking_id as string,
      sharerId: r.sharer_id as string,
      latitude: r.latitude as number,
      longitude: r.longitude as number,
      accuracyM: (r.accuracy_m as number | null) ?? null,
      expiresAt: r.expires_at as string,
      updatedAt: r.updated_at as string,
    }))
}

/** One tap = one share. The browser asks permission; nothing runs in background. */
export function shareMyLocation(
  bookingId: string,
  minutes = 60
): Promise<{ error: string | null }> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({ error: 'Location is not available on this device.' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { error } = await supabase.rpc('share_location', {
          p_booking_id: bookingId,
          p_lat: pos.coords.latitude,
          p_lng: pos.coords.longitude,
          p_accuracy: pos.coords.accuracy ?? null,
          p_minutes: minutes,
        })
        resolve({ error: error?.message ?? null })
      },
      () =>
        resolve({
          error:
            'Location permission was not given. Nothing was shared. You can allow it in your browser settings and try again.',
        }),
      { enableHighAccuracy: true, timeout: 15000 }
    )
  })
}

export async function stopSharingLocation(
  bookingId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('stop_location_share', {
    p_booking_id: bookingId,
  })
  return { error: error?.message ?? null }
}

export function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`
}
