import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api'
import { areas, subjects } from '@/lib/db'
import { patchMe, type Me } from '@/lib/me'
import { mutate } from '@/lib/mutate'

export const SUBJECT_OPTIONS: string[] = [...subjects]

export const GRADE_OPTIONS = [
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
  'University',
]

export const LANGUAGE_OPTIONS = [
  'Amharic',
  'English',
  'Afaan Oromoo',
  'Tigrinya',
  'Somali',
  'Arabic',
  'French',
]

export const AREA_OPTIONS: string[] = [...areas]

export const DAY_OPTIONS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export function asNumberString(value: unknown, fallback = ''): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string' && value.trim() !== '') return value
  return fallback
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

export function asBool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

export function prefsSection(me: Me, key: string): Record<string, unknown> {
  const section = me.prefs?.[key]
  return section && typeof section === 'object' && !Array.isArray(section)
    ? (section as Record<string, unknown>)
    : {}
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'A'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

/** Accepts an absolute http(s) URL, a root-relative path, or empty. */
export function isValidLink(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  if (trimmed.startsWith('/')) return true
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function useSaver(email: string, onSaved: (me: Me) => void) {
  const [saving, setSaving] = useState(false)

  async function save(
    payload: Record<string, unknown>,
    message: string
  ): Promise<boolean> {
    setSaving(true)
    try {
      const result = await mutate(
        () => patchMe(payload, email),
        () => toast.success(`${message} (preview)`)
      )
      if (result) {
        onSaved(result)
        toast.success(message)
      }
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        toast.error('Please sign in again to save your profile')
      } else if (err instanceof ApiError && err.status === 403) {
        toast.error('You do not have permission to update this profile')
      } else {
        toast.error('Could not save your profile. Please try again.')
      }
      return false
    } finally {
      setSaving(false)
    }
  }

  return { saving, save }
}

export type EditorProps = {
  me: Me
  email: string
  onSaved: (me: Me) => void
}

export * from './profile-ui'
