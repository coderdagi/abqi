/**
 * Custom address input — the "Other / custom address" choice next to the
 * preset areas (Bole, Kazanchis, …) in `reference-data.ts`.
 *
 * Privacy split, enforced in the database (migration
 * 20261230230000_custom_address.sql):
 * - Public: only `publicAreaLabel()` — "Sub-city, City" — is stored in the
 *   public `area` column of teachers / teacher_ads / bookings, so public
 *   listings and filters show sub-city + city only.
 * - Private: the exact parts (kebele, landmark, full structured address)
 *   live in `teacher_private_addresses` / `ad_private_addresses` (RLS:
 *   owner, staff, or a student/parent with a confirmed booking) or, for a
 *   booking, in the booking row itself (RLS: booking parties + staff).
 */
import { areas } from './reference-data'

/** Select value for the "Other / custom address" option. Never stored. */
export const CUSTOM_AREA_VALUE = '__custom__'

export interface CustomAddress {
  city: string
  subCity: string
  kebele: string
  landmark: string
}

export const emptyCustomAddress: CustomAddress = {
  city: '',
  subCity: '',
  kebele: '',
  landmark: '',
}

export const CUSTOM_ADDRESS_LIMITS = {
  city: 60,
  subCity: 60,
  kebele: 40,
  landmark: 120,
} as const

export function isPresetArea(value: string | null | undefined): boolean {
  return Boolean(value) && (areas as readonly string[]).includes(value ?? '')
}

export function trimCustomAddress(custom: CustomAddress): CustomAddress {
  return {
    city: custom.city.trim().slice(0, CUSTOM_ADDRESS_LIMITS.city),
    subCity: custom.subCity.trim().slice(0, CUSTOM_ADDRESS_LIMITS.subCity),
    kebele: custom.kebele.trim().slice(0, CUSTOM_ADDRESS_LIMITS.kebele),
    landmark: custom.landmark.trim().slice(0, CUSTOM_ADDRESS_LIMITS.landmark),
  }
}

/**
 * Returns an error message key (`address.required`) when the custom
 * address is incomplete, or null when it is usable. City and sub-city are
 * required; kebele and landmark are optional exact-address details.
 */
export function validateCustomAddress(custom: CustomAddress): string | null {
  const trimmed = trimCustomAddress(custom)
  if (trimmed.city.length < 2 || trimmed.subCity.length < 2) {
    return 'address.required'
  }
  return null
}

/** What everyone may see: "Sub-city, City" (never kebele/landmark). */
export function publicAreaLabel(custom: CustomAddress): string {
  const trimmed = trimCustomAddress(custom)
  return [trimmed.subCity, trimmed.city].filter(Boolean).join(', ')
}

/** The exact address, for booking parties + staff only. */
export function exactAddressLabel(custom: CustomAddress): string {
  const trimmed = trimCustomAddress(custom)
  return [
    trimmed.landmark,
    trimmed.kebele ? `Kebele ${trimmed.kebele.replace(/^kebele\s+/i, '')}` : '',
    trimmed.subCity,
    trimmed.city,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * Resolves a picker selection to what gets stored: the preset string, the
 * empty string (online / not set, where the form allows it), or the public
 * "Sub-city, City" label plus the private structured address.
 */
export function resolveAreaSelection(
  selection: string,
  custom: CustomAddress
): { area: string; customAddress: CustomAddress | null } {
  if (selection === CUSTOM_AREA_VALUE) {
    const trimmed = trimCustomAddress(custom)
    return { area: publicAreaLabel(trimmed), customAddress: trimmed }
  }
  return { area: selection, customAddress: null }
}

/**
 * Initial picker state for a stored public `area` value plus any private
 * address already loaded for the owner. A non-preset, non-empty area is a
 * custom public label, so the picker reopens on "Other" with the
 * sub-city/city parsed back out when no private row is available.
 */
export function areaSelectionFor(
  area: string | null | undefined,
  customAddress?: CustomAddress | null,
  fallback = ''
): { selection: string; custom: CustomAddress } {
  if (customAddress && (customAddress.city || customAddress.subCity)) {
    return { selection: CUSTOM_AREA_VALUE, custom: { ...customAddress } }
  }
  const value = (area ?? '').trim()
  if (!value) return { selection: fallback, custom: { ...emptyCustomAddress } }
  if (isPresetArea(value)) {
    return { selection: value, custom: { ...emptyCustomAddress } }
  }
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  return {
    selection: CUSTOM_AREA_VALUE,
    custom: {
      ...emptyCustomAddress,
      subCity: parts.length > 1 ? parts.slice(0, -1).join(', ') : '',
      city: parts.length > 1 ? parts[parts.length - 1] : value,
    },
  }
}

/** Extra filter options: custom public areas actually present in the data. */
export function customAreaOptions(
  values: (string | null | undefined)[]
): string[] {
  const seen = new Set<string>()
  for (const value of values) {
    const area = (value ?? '').trim()
    if (area && !isPresetArea(area)) seen.add(area)
  }
  return [...seen].sort((a, b) => a.localeCompare(b))
}

export function customAddressFromRow(
  row:
    | {
        city?: string | null
        sub_city?: string | null
        kebele?: string | null
        landmark?: string | null
      }
    | null
    | undefined
): CustomAddress | null {
  if (!row || (!row.city && !row.sub_city)) return null
  return {
    city: row.city ?? '',
    subCity: row.sub_city ?? '',
    kebele: row.kebele ?? '',
    landmark: row.landmark ?? '',
  }
}

export function customAddressToRow(custom: CustomAddress) {
  const trimmed = trimCustomAddress(custom)
  return {
    city: trimmed.city,
    sub_city: trimmed.subCity,
    kebele: trimmed.kebele || null,
    landmark: trimmed.landmark || null,
  }
}

/** Reads a custom address stored in a private profile prefs section. */
export function customAddressFromPrefs(value: unknown): CustomAddress | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const text = (key: string) =>
    typeof record[key] === 'string' ? (record[key] as string) : ''
  const custom: CustomAddress = {
    city: text('city'),
    subCity: text('subCity'),
    kebele: text('kebele'),
    landmark: text('landmark'),
  }
  return custom.city || custom.subCity ? custom : null
}
