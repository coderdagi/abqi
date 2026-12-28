/**
 * Privacy-safe funnel counters — aggregate daily counts only.
 *
 * The database stores one number per (day, event): no user id, no
 * IP, no device, no session, nothing that can be traced to a person
 * (see supabase/migrations/*_funnel_counters.sql). Sign-in events go
 * through the record_funnel_sign_in RPC, which accepts only the two
 * sign-in event names; request/payment/confirmed are counted by a
 * database trigger on real booking transitions, never by the client.
 *
 * Counting is fire-and-forget: it must never delay or break sign-in.
 */
import { supabase } from './supabase'

export type FunnelEvent =
  | 'sign_in_started'
  | 'sign_in_finished'
  | 'request_sent'
  | 'payment_reference_submitted'
  | 'booking_confirmed'

export const FUNNEL_STEPS: { event: FunnelEvent; label: string }[] = [
  { event: 'sign_in_started', label: 'Sign-in started' },
  { event: 'sign_in_finished', label: 'Sign-in finished' },
  { event: 'request_sent', label: 'Lesson requested' },
  { event: 'payment_reference_submitted', label: 'Payment reference sent' },
  { event: 'booking_confirmed', label: 'Booking confirmed' },
]

export interface FunnelDayRow {
  day: string // YYYY-MM-DD, Africa/Addis_Ababa
  event: FunnelEvent
  count: number
}

const THROTTLE_MS = 60_000

/**
 * Count a sign-in event at most once a minute per tab, so a double
 * tap, a remount or the Telegram fallback button cannot count the
 * same attempt twice. The throttle stamp stays in sessionStorage on
 * this device only — nothing about it is sent anywhere.
 */
function recordSignIn(event: 'sign_in_started' | 'sign_in_finished'): void {
  try {
    const key = `abqi-funnel-${event}`
    const last = Number(window.sessionStorage.getItem(key) ?? 0)
    if (Date.now() - last < THROTTLE_MS) return
    window.sessionStorage.setItem(key, String(Date.now()))
  } catch {
    // Storage unavailable (private mode etc.) — still count once.
  }
  void supabase.rpc('record_funnel_sign_in', { p_event: event }).then(
    () => undefined,
    () => undefined
  )
}

/** User tapped Telegram sign-in or submitted the username form. */
export function recordSignInStarted(): void {
  recordSignIn('sign_in_started')
}

/** Sign-in completed and a real session exists (server enforces it). */
export function recordSignInFinished(): void {
  recordSignIn('sign_in_finished')
}

/** Today in Ethiopia time, matching the database day bucket. */
export function addisToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

export interface FunnelStepSummary {
  event: FunnelEvent
  label: string
  count: number
  /** Percent of the previous step, or null when it cannot be known. */
  conversionFromPrevious: number | null
}

/**
 * Sum the last `days` days (including today) per funnel step.
 * These are counts of events in the period, not the same people
 * tracked through — by design there is no per-person record.
 */
export function summarizeFunnel(
  rows: FunnelDayRow[],
  days: 7 | 30,
  today: string = addisToday()
): FunnelStepSummary[] {
  const from = shiftDay(today, -(days - 1))
  const totals = new Map<FunnelEvent, number>()
  for (const row of rows) {
    if (row.day < from || row.day > today) continue
    totals.set(row.event, (totals.get(row.event) ?? 0) + row.count)
  }
  return FUNNEL_STEPS.map((step, index) => {
    const count = totals.get(step.event) ?? 0
    const previous =
      index === 0 ? null : (totals.get(FUNNEL_STEPS[index - 1].event) ?? 0)
    return {
      ...step,
      count,
      conversionFromPrevious:
        previous === null || previous === 0
          ? null
          : Math.round((count / previous) * 1000) / 10,
    }
  })
}

/**
 * Last 30 days of counters. RLS allows staff (admin/owner) only;
 * anyone else gets an error or no rows, never the counts.
 */
export async function fetchFunnelDaily(): Promise<{
  rows: FunnelDayRow[]
  error: string | null
}> {
  const from = shiftDay(addisToday(), -29)
  const { data, error } = await supabase
    .from('funnel_daily')
    .select('day, event, count')
    .gte('day', from)
    .order('day', { ascending: true })
  if (error) return { rows: [], error: error.message }
  return {
    rows: (data ?? []).map((row) => ({
      day: String(row.day),
      event: row.event as FunnelEvent,
      count: Number(row.count) || 0,
    })),
    error: null,
  }
}
