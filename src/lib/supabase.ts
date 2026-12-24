/**
 * LEGACY — data features only. Auth no longer uses Supabase: sign-up,
 * sign-in, verification, password reset and sign-out go through the Abqi
 * API (`src/lib/api-auth.ts`, Express + MySQL).
 *
 * TODO(legacy-supabase): the features still reading/writing through this
 * client — teacher directory, bookings, children, reviews, live rooms,
 * attendance check-in, public teacher profile, own-profile/settings
 * (`src/lib/me.ts`, `src/hooks/use-own-profile.ts`) and the `supabase.auth
 * .getUser()` calls inside those data helpers — must move to `/api/*`
 * endpoints. Until then they need the legacy `VITE_SUPABASE_*` variables
 * (see `.env.example`); without them this client is created against a
 * placeholder host so importing it cannot crash the app, and those legacy
 * features simply fail to load data. Nothing on the auth path imports
 * this module anymore.
 */
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  // eslint-disable-next-line no-console
  console.warn(
    '[supabase] legacy VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set — legacy data features (directory, bookings, …) will not load. Auth is unaffected.'
  )
}

export const supabase = createClient(
  url || 'https://legacy-supabase-not-configured.invalid',
  anonKey || 'legacy-not-configured',
  {
    // Kept as-is for the transition: a browser that still holds a legacy
    // session keeps legacy data features working until it expires. New
    // sign-ins never create one.
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
)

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
    .select('*')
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
 * Fetch a teacher's public profile by their share slug. Anyone can read this
 * (RLS: "profiles: anyone can read teacher profiles") — it's what the
 * teacher's profile-share QR code resolves to, signed in or not.
 */
export async function fetchTeacherBySlug(
  slug: string
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('teacher_slug', slug)
    .eq('role', 'teacher')
    .maybeSingle()
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[supabase] failed to load teacher profile:', error.message)
    return null
  }
  return data as Profile | null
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
