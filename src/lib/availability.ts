/**
 * Teacher availability + duration pricing (Phase 4).
 *
 * Pure slot/pricing logic (unit-tested) plus Supabase reads for the
 * Phase 4 tables (`teacher_availability`, `teacher_availability_exceptions`
 * — migration 20261223140000, NOT applied to production yet). Every read
 * degrades honestly: when the tables do not exist the status is
 * 'unavailable' and the UI falls back to a free-text time *request* that
 * is never presented as a confirmed slot.
 *
 * Times are Africa/Addis_Ababa wall-clock "HH:MM" strings, matching the
 * existing `booking_time` text convention. Dates are ISO "YYYY-MM-DD".
 */
import { supabase } from './supabase'

export interface AvailabilityWindow {
  /** 0 = Sunday … 6 = Saturday (JS Date#getDay convention). */
  weekday: number
  startTime: string // "HH:MM"
  endTime: string // "HH:MM"
}

export interface AvailabilityException {
  date: string // "YYYY-MM-DD"
  /** Null start/end = whole day unavailable. */
  startTime: string | null
  endTime: string | null
  note: string
}

export interface TimeRange {
  startTime: string
  endTime: string
}

export const DURATION_OPTIONS = [30, 45, 60, 90, 120] as const
export type DurationMinutes = (typeof DURATION_OPTIONS)[number]

export function timeToMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

export function minutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(minutes)))
  const hours = Math.floor(clamped / 60)
  const mins = clamped % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

export function durationMinutes(startTime: string, endTime: string): number | null {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  if (start === null || end === null || end <= start) return null
  return end - start
}

/**
 * `price_etb` is the price of a standard 60-minute lesson. Longer/shorter
 * lessons scale linearly, rounded to the nearest 5 ETB. The Phase 4
 * migration recomputes this server-side; the client value is display-only.
 */
export function priceForDuration(pricePerHourEtb: number, minutes: number): number {
  if (!Number.isFinite(pricePerHourEtb) || pricePerHourEtb <= 0) return 0
  if (!Number.isFinite(minutes) || minutes <= 0) return 0
  return Math.round(((pricePerHourEtb * minutes) / 60) / 5) * 5
}

export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  const aStart = timeToMinutes(a.startTime)
  const aEnd = timeToMinutes(a.endTime)
  const bStart = timeToMinutes(b.startTime)
  const bEnd = timeToMinutes(b.endTime)
  if (aStart === null || aEnd === null || bStart === null || bEnd === null) {
    return false
  }
  return aStart < bEnd && bStart < aEnd
}

/** Weekday (0=Sunday) for an ISO date, computed in UTC to avoid TZ drift. */
export function weekdayForDate(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  const parsed = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  )
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.getUTCDay()
}

/**
 * Bookable start times for one date: weekly windows for that weekday,
 * minus exception ranges (or the whole day), minus already-booked ranges,
 * stepped every 30 minutes, each slot fitting `minutes` inside a window.
 */
export function slotsForDate(input: {
  date: string
  windows: AvailabilityWindow[]
  exceptions?: AvailabilityException[]
  booked?: TimeRange[]
  minutes: number
  stepMinutes?: number
}): TimeRange[] {
  const weekday = weekdayForDate(input.date)
  if (weekday === null || input.minutes <= 0) return []
  const step = input.stepMinutes ?? 30
  const dayExceptions = (input.exceptions ?? []).filter(
    (exception) => exception.date === input.date
  )
  if (
    dayExceptions.some(
      (exception) => exception.startTime === null || exception.endTime === null
    )
  ) {
    return []
  }
  const blocked: TimeRange[] = [
    ...dayExceptions
      .filter(
        (exception): exception is AvailabilityException & TimeRange =>
          exception.startTime !== null && exception.endTime !== null
      )
      .map((exception) => ({
        startTime: exception.startTime,
        endTime: exception.endTime,
      })),
    ...(input.booked ?? []),
  ]

  const slots: TimeRange[] = []
  for (const window of input.windows) {
    if (window.weekday !== weekday) continue
    const windowStart = timeToMinutes(window.startTime)
    const windowEnd = timeToMinutes(window.endTime)
    if (windowStart === null || windowEnd === null) continue
    for (
      let start = windowStart;
      start + input.minutes <= windowEnd;
      start += step
    ) {
      const slot = {
        startTime: minutesToTime(start),
        endTime: minutesToTime(start + input.minutes),
      }
      if (blocked.some((range) => rangesOverlap(slot, range))) continue
      if (
        !slots.some(
          (existing) =>
            existing.startTime === slot.startTime &&
            existing.endTime === slot.endTime
        )
      ) {
        slots.push(slot)
      }
    }
  }
  return slots.sort((a, b) => a.startTime.localeCompare(b.startTime))
}

export type AvailabilityStatus = 'ready' | 'unavailable' | 'error'

export interface TeacherAvailability {
  status: AvailabilityStatus
  windows: AvailabilityWindow[]
  exceptions: AvailabilityException[]
}

function isMissingTable(message: string): boolean {
  return /teacher_availability|relation|schema cache|does not exist/i.test(
    message
  )
}

/** Weekly windows + upcoming exceptions for one teacher (public read). */
export async function fetchTeacherAvailability(
  teacherId: string
): Promise<TeacherAvailability> {
  const [windowsResult, exceptionsResult] = await Promise.all([
    supabase
      .from('teacher_availability')
      .select('weekday, start_time, end_time')
      .eq('teacher_id', teacherId)
      .eq('is_active', true),
    supabase
      .from('teacher_availability_exceptions')
      .select('exception_date, start_time, end_time, note')
      .eq('teacher_id', teacherId)
      .gte('exception_date', new Date().toISOString().slice(0, 10)),
  ])
  const error = windowsResult.error ?? exceptionsResult.error
  if (error) {
    return {
      status: isMissingTable(error.message) ? 'unavailable' : 'error',
      windows: [],
      exceptions: [],
    }
  }
  return {
    status: 'ready',
    windows: (
      (windowsResult.data ?? []) as {
        weekday: number
        start_time: string
        end_time: string
      }[]
    ).map((row) => ({
      weekday: row.weekday,
      startTime: row.start_time.slice(0, 5),
      endTime: row.end_time.slice(0, 5),
    })),
    exceptions: (
      (exceptionsResult.data ?? []) as {
        exception_date: string
        start_time: string | null
        end_time: string | null
        note: string | null
      }[]
    ).map((row) => ({
      date: row.exception_date,
      startTime: row.start_time?.slice(0, 5) ?? null,
      endTime: row.end_time?.slice(0, 5) ?? null,
      note: row.note ?? '',
    })),
  }
}

/**
 * Teacher ids that have at least one active availability window, for the
 * "has open slots" search filter. Returns null when the availability
 * tables are not applied yet — the filter then disables itself honestly
 * instead of silently matching nobody/everybody.
 */
export async function fetchTeacherIdsWithAvailability(): Promise<Set<
  string
> | null> {
  const { data, error } = await supabase
    .from('teacher_availability')
    .select('teacher_id')
    .eq('is_active', true)
    .limit(1000)
  if (error) return null
  return new Set(
    ((data ?? []) as { teacher_id: string }[]).map((row) => row.teacher_id)
  )
}

/**
 * Replace the signed-in teacher's weekly windows. RLS scopes writes to
 * `teacher_id = auth.uid()` (teachers.id = user id by convention).
 */
export async function saveOwnAvailability(
  windows: AvailabilityWindow[]
): Promise<{ error: string | null; unavailable: boolean }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'You must be signed in.', unavailable: false }
  const teacherId = auth.user.id
  const { error: deleteError } = await supabase
    .from('teacher_availability')
    .delete()
    .eq('teacher_id', teacherId)
  if (deleteError) {
    return {
      error: deleteError.message,
      unavailable: isMissingTable(deleteError.message),
    }
  }
  if (windows.length === 0) return { error: null, unavailable: false }
  const { error } = await supabase.from('teacher_availability').insert(
    windows.map((window) => ({
      teacher_id: teacherId,
      weekday: window.weekday,
      start_time: window.startTime,
      end_time: window.endTime,
      is_active: true,
    }))
  )
  if (error) {
    return { error: error.message, unavailable: isMissingTable(error.message) }
  }
  return { error: null, unavailable: false }
}
