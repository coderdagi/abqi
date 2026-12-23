/**
 * Real Supabase client — the only source of truth for accounts and auth.
 *
 * There is no demo/mock login path anymore: every account is a real sign-up
 * against this project (see supabase/profiles, created by a database trigger
 * the moment someone signs up). The anon key below is safe to ship to the
 * browser — it only grants what the Row Level Security policies allow.
 */
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  // eslint-disable-next-line no-console
  console.error(
    '[supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing — sign-in and sign-up will fail.'
  )
}

export const supabase = createClient(url ?? '', anonKey ?? '', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

export type AppRole = 'learner' | 'parent' | 'teacher' | 'admin' | 'owner'

export interface Profile {
  id: string
  email: string
  name: string
  role: AppRole
  phone: string | null
  teacher_slug: string | null
  created_at: string
  updated_at: string
  onboarding_completed: boolean
}

/** Fetch the signed-in user's profile row (created automatically on sign-up). */
export async function fetchOwnProfile(): Promise<Profile | null> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, email, name, role, phone, teacher_slug, created_at, updated_at, onboarding_completed'
    )
    .eq('id', auth.user.id)
    .maybeSingle()
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load profile:', error.message)
    return null
  }
  return data as Profile | null
}

/**
 * Fetch a teacher's public profile by their share slug — what the
 * teacher's profile-share QR code resolves to, signed in or not.
 *
 * Only public identity fields are read (id/name/slug): email and phone
 * are never exposed on the public page. Prefers the
 * `public_teacher_profiles` view from the Phase 2 migration; until that
 * migration is applied it falls back to explicit columns on `profiles`
 * (still never `select('*')`).
 */
export async function fetchTeacherBySlug(
  slug: string
): Promise<Profile | null> {
  const view = await supabase
    .from('public_teacher_profiles')
    .select('id, name, teacher_slug, created_at')
    .eq('teacher_slug', slug)
    .maybeSingle()
  const row = view.error
    ? (
        await supabase
          .from('profiles')
          .select('id, name, role, teacher_slug, created_at')
          .eq('teacher_slug', slug)
          .eq('role', 'teacher')
          .maybeSingle()
      ).data
    : view.data
  if (!row) return null
  const publicRow = row as {
    id: string
    name: string
    teacher_slug: string | null
    created_at: string
  }
  return {
    id: publicRow.id,
    email: '',
    name: publicRow.name,
    role: 'teacher',
    phone: null,
    teacher_slug: publicRow.teacher_slug,
    created_at: publicRow.created_at,
    updated_at: publicRow.created_at,
    onboarding_completed: true,
  }
}

export interface CheckinSession {
  id: string
  teacher_id: string
  title: string
  session_date: string
  is_open: boolean
  created_at: string
}

/** Teacher action: open a fresh per-lesson attendance check-in session. */
export async function createCheckinSession(
  title: string,
  sessionDate: string
): Promise<CheckinSession | null> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null
  const { data, error } = await supabase
    .from('checkin_sessions')
    .insert({ teacher_id: auth.user.id, title, session_date: sessionDate })
    .select('*')
    .single()
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to create check-in session:', error.message)
    return null
  }
  return data as CheckinSession
}

/** Teacher action: close a session so the QR code stops accepting check-ins. */
export async function closeCheckinSession(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('checkin_sessions')
    .update({ is_open: false })
    .eq('id', id)
  return !error
}

/** Any signed-in user can read a session while it's open (what the QR scan loads). */
export async function fetchCheckinSession(
  id: string
): Promise<CheckinSession | null> {
  const { data, error } = await supabase
    .from('checkin_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load check-in session:', error.message)
    return null
  }
  return data as CheckinSession | null
}

/** Student action: mark themselves present for an open session. */
export async function checkInToSession(
  sessionId: string
): Promise<{ ok: boolean; message?: string }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { ok: false, message: 'Sign in to check in.' }
  const { error } = await supabase
    .from('attendance_checkins')
    .insert({ session_id: sessionId, student_id: auth.user.id })
  if (error) {
    if (error.code === '23505') {
      return { ok: true, message: 'You were already checked in.' }
    }
    return { ok: false, message: error.message }
  }
  return { ok: true }
}

export interface AttendanceCheckin {
  id: string
  session_id: string
  student_id: string
  checked_in_at: string
}

/** Teacher action: list who has checked in to one of their sessions. */
export async function listSessionCheckins(
  sessionId: string
): Promise<AttendanceCheckin[]> {
  const { data, error } = await supabase
    .from('attendance_checkins')
    .select('*')
    .eq('session_id', sessionId)
    .order('checked_in_at', { ascending: true })
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load check-ins:', error.message)
    return []
  }
  return (data as AttendanceCheckin[]) ?? []
}
