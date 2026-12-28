/**
 * Remember the last booking choices on this device so a repeat booking
 * takes fewer taps: subject, area and format are prefilled next time.
 * Device-local only (localStorage) — never sent anywhere, and every
 * value is still shown in the form for the user to change.
 */
export interface BookingPrefs {
  subject?: string
  area?: string
  format?: 'online' | 'in-person'
}

const STORAGE_KEY = 'abqi_last_booking_prefs'

export function loadBookingPrefs(): BookingPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const record = parsed as Record<string, unknown>
    return {
      subject:
        typeof record.subject === 'string' && record.subject
          ? record.subject
          : undefined,
      area:
        typeof record.area === 'string' && record.area
          ? record.area
          : undefined,
      format:
        record.format === 'online' || record.format === 'in-person'
          ? record.format
          : undefined,
    }
  } catch {
    return {}
  }
}

export function saveBookingPrefs(prefs: BookingPrefs): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...loadBookingPrefs(), ...prefs })
    )
  } catch {
    // Storage unavailable (private mode etc.) — booking still works,
    // the choices just will not be remembered.
  }
}
