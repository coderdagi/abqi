import { apiGet, apiPatch, apiPut } from '@/lib/api'

/** Response shape of GET/PATCH /api/me. */
export interface Me {
  id: string | null
  name: string
  email: string
  role: string
  phone: string
  status: string
  createdAt: string | null
  prefs: Record<string, unknown>
}

function emailQuery(email?: string | null): string {
  return email ? `?email=${encodeURIComponent(email)}` : ''
}

export function fetchMe(email?: string | null): Promise<Me> {
  return apiGet<Me>(`/me${emailQuery(email)}`)
}

export function patchMe(
  body: Record<string, unknown>,
  email?: string | null
): Promise<Me> {
  return apiPatch<Me>(`/me${emailQuery(email)}`, body)
}

/** Merge one settings section (notifications, appearance…) into user_prefs. */
export function savePrefs(
  section: string,
  data: Record<string, unknown>,
  email?: string | null
): Promise<Record<string, unknown>> {
  return savePrefsPatch({ [section]: data }, email)
}

/** Merge several preference sections (e.g. display + language) at once. */
export function savePrefsPatch(
  patch: Record<string, unknown>,
  email?: string | null
): Promise<Record<string, unknown>> {
  return apiPut<Record<string, unknown>>(`/me/prefs${emailQuery(email)}`, patch)
}
