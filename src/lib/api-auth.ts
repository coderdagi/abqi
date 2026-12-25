/**
 * Auth client — Supabase Auth (project `abqi-production`).
 *
 * Deployment shape (2026-12-25): frontend on Vercel (abqi.org.et / www,
 * DNS at ethio telecom), auth + database on Supabase, auth email sent by
 * Supabase through Resend SMTP (sender admin@send.abqi.org.et, domain
 * verified in ethio telecom DNS). The Plesk API (api.abqi.org.et) is no
 * longer used by the frontend.
 *
 * The exported function names/signatures are unchanged from the previous
 * API-backed client so the auth forms did not need to change:
 * sign-up emails a 6-digit code, `/otp` verifies it, sign-in returns the
 * user, password reset is code + new password.
 */
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

/** @deprecated Plesk API retired; kept so legacy api.ts compiles. */
export const API_BASE_URL = ''

export type SignupRole = 'learner' | 'parent' | 'teacher'

export interface ApiUser {
  id: string | number
  name: string
  email: string
  role: string
}

/** An auth request that failed — `status` is 0 when unreachable. */
export class ApiAuthError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiAuthError'
    this.status = status
  }
}

function fail(error: { message?: string; status?: number } | null): never {
  const message = error?.message || 'Something went wrong. Please try again.'
  // Supabase's wording for a wrong password is fine; make the common
  // unconfirmed-email case actionable.
  throw new ApiAuthError(
    error?.status ?? 400,
    /email not confirmed/i.test(message)
      ? 'Please verify your email first — enter the code we sent you.'
      : message
  )
}

async function toApiUser(user: User): Promise<ApiUser> {
  const email = user.email ?? ''
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  let name = typeof meta.name === 'string' && meta.name ? meta.name : ''
  let role = typeof meta.role === 'string' && meta.role ? meta.role : ''
  // Profile row (created by the on_auth_user_created trigger) is the
  // source of truth for name/role; metadata is the fallback.
  const { data } = await supabase
    .from('profiles')
    .select('name, role')
    .eq('id', user.id)
    .maybeSingle()
  if (data) {
    if (typeof data.name === 'string' && data.name) name = data.name
    if (typeof data.role === 'string' && data.role) role = data.role
  }
  return {
    id: user.id,
    email,
    name: name || email.split('@')[0],
    role: role || 'learner',
  }
}

/**
 * The signed-in user from the Supabase session, or `null` when signed out.
 */
export async function fetchCurrentUser(): Promise<ApiUser | null> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return toApiUser(data.user)
}

/** Create the account and email a 6-digit verification code. No session yet. */
export async function apiSignup(input: {
  name: string
  email: string
  password: string
  role: SignupRole
}): Promise<void> {
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { name: input.name, role: input.role },
      emailRedirectTo: `${window.location.origin}/sign-in`,
    },
  })
  if (error) fail(error)
  // Supabase returns an obfuscated user with no identities when the email
  // is already registered (anti-enumeration). Treat it as "check your
  // inbox / sign in" rather than pretending a fresh code was sent.
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    throw new ApiAuthError(
      409,
      'This email already has an account. Sign in, or use “Forgot password”.'
    )
  }
}

/** Verify the signup code. Returns the user (session started by Supabase). */
export async function apiVerify(
  email: string,
  code: string
): Promise<ApiUser | null> {
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: 'signup',
  })
  if (error) fail(error)
  return data.user ? toApiUser(data.user) : fetchCurrentUser()
}

/** Send a fresh signup verification code. */
export async function apiResend(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  if (error) fail(error)
}

/** Sign in with email + password. */
export async function apiLogin(
  email: string,
  password: string
): Promise<ApiUser> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  if (error) fail(error)
  if (!data.user) {
    throw new ApiAuthError(401, 'Invalid login credentials')
  }
  return toApiUser(data.user)
}

/** Sign out. */
export async function apiLogout(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) fail(error)
}

/** Email a 6-digit password-reset code (recovery template carries it). */
export async function apiForgot(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/otp?purpose=recovery`,
  })
  if (error) fail(error)
}

/** Set a new password with the reset code. */
export async function apiReset(
  email: string,
  code: string,
  password: string
): Promise<ApiUser | null> {
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: 'recovery',
  })
  if (error) fail(error)
  const { error: updateError } = await supabase.auth.updateUser({ password })
  if (updateError) fail(updateError)
  return data.user ? toApiUser(data.user) : fetchCurrentUser()
}

/** Map an auth user onto the snapshot shape `useAuthStore` persists. */
export function toAuthUser(user: ApiUser, onboardingCompleted = true) {
  return {
    accountNo: String(user.id).slice(0, 8).toUpperCase(),
    email: user.email,
    name: user.name,
    role: [user.role],
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    onboardingCompleted,
  }
}
