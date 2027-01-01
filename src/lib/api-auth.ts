/**
 * Auth client — Telegram, Google and admin-given username/password,
 * on Supabase Auth (project `abqi-production`).
 *
 * There is no email-code path. Google lives in src/lib/google-auth.ts. The official Telegram Login
 * Widget returns a signed payload; the `telegram-auth` Edge Function verifies
 * it with the bot token (server secret), finds/creates the Supabase user and
 * returns a one-time token_hash; `verifyOtp` turns that into a real Supabase
 * session. No email is sent at any point.
 *
 * Frontend: Vercel (abqi.org.et / www, DNS at ethio telecom).
 * Bot username (public): VITE_TELEGRAM_BOT_USERNAME.
 */
import type { User } from '@supabase/supabase-js'
import { recordSignInFinished, recordSignInStarted } from '@/lib/funnel'
import { supabase } from '@/lib/supabase'

/** @deprecated Plesk API retired; kept so legacy api.ts compiles. */
export const API_BASE_URL = ''

export type SignupRole = 'learner' | 'parent' | 'teacher'

export interface ApiUser {
  id: string | number
  name: string
  /**
   * Always '' for Telegram accounts: the internal
   * tg<id>@telegram.abqi.org.et identifier is not a mailbox and must never
   * be shown as a contact email.
   */
  email: string
  /** Active (primary) role — profiles.role. */
  role: string
  /** Every held role, active first: [role, ...additional_roles]. */
  roles: string[]
  username?: string
  mustChangePassword?: boolean
  /** Brand-new Google account that has not chosen Teacher/Student/Parent yet. */
  roleChoicePending?: boolean
}

/** Signed payload from the official Telegram Login Widget callback. */
export interface TelegramAuthPayload {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
  auth_date: number
  hash: string
}

/** An auth request that failed — `status` is 0 when unreachable. */
export class ApiAuthError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.name = 'ApiAuthError'
    this.status = status
    this.code = code
  }
}

/** Public bot username (no @), or '' when Telegram login is not set up yet. */
export function telegramBotUsername(): string {
  const raw = (
    (import.meta.env.VITE_TELEGRAM_BOT_USERNAME as string | undefined) ?? ''
  )
    .trim()
    .replace(/^@/, '')
  return /^[A-Za-z0-9_]{5,32}$/.test(raw) ? raw : ''
}

export function isTelegramConfigured(): boolean {
  return telegramBotUsername() !== '' || telegramClientId() !== ''
}

/** Public Telegram OIDC Client ID (BotFather > Web Login), or ''. */
export function telegramClientId(): string {
  const raw = (
    (import.meta.env.VITE_TELEGRAM_CLIENT_ID as string | undefined) ?? ''
  ).trim()
  return /^\d{5,20}$/.test(raw) ? raw : ''
}

const INTERNAL_EMAIL = /^(tg\d+@telegram|[^@]+@accounts)\.abqi\.org\.et$/i

async function toApiUser(user: User): Promise<ApiUser> {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  let name = typeof meta.name === 'string' && meta.name ? meta.name : ''
  let role = typeof meta.role === 'string' && meta.role ? meta.role : ''
  let additionalRoles: string[] = []
  // Profile row is the source of truth for name/role; metadata is fallback.
  let { data } = await supabase
    .from('profiles')
    .select(
      'name, role, additional_roles, username, must_change_password, role_choice_pending'
    )
    .eq('id', user.id)
    .maybeSingle()
  if (!data) {
    // Pre-migration fallback (role_choice_pending column missing).
    const retry = await supabase
      .from('profiles')
      .select('name, role, additional_roles, username, must_change_password')
      .eq('id', user.id)
      .maybeSingle()
    data = retry.data as typeof data
  }
  let username: string | undefined
  let mustChangePassword = false
  let roleChoicePending = false
  if (data) {
    if (typeof data.name === 'string' && data.name) name = data.name
    if (typeof data.role === 'string' && data.role) role = data.role
    if (Array.isArray(data.additional_roles))
      additionalRoles = data.additional_roles.filter(
        (r): r is string => typeof r === 'string' && Boolean(r)
      )
    if (typeof data.username === 'string' && data.username)
      username = data.username
    mustChangePassword = data.must_change_password === true
    roleChoicePending =
      (data as { role_choice_pending?: unknown }).role_choice_pending === true
  }
  const email = user.email && !INTERNAL_EMAIL.test(user.email) ? user.email : ''
  const primary = role || 'learner'
  return {
    id: user.id,
    email,
    name: name || 'Abqi user',
    role: primary,
    roles: [...new Set([primary, ...additionalRoles])],
    username,
    mustChangePassword,
    roleChoicePending,
  }
}

/** Signed-in user from the Supabase session, or `null` when signed out. */
export async function fetchCurrentUser(): Promise<ApiUser | null> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return toApiUser(data.user)
}

interface TelegramAuthResponse {
  token_hash?: string
  is_new_user?: boolean
  /** Held roles after sign-in (primary first), when the server sends them. */
  user?: { roles?: string[] }
  roles?: string[]
  error?: string
}

/**
 * Exchange a verified Telegram payload (OAuth id_token, legacy widget
 * payload, or Mini App init_data) for a Supabase session.
 * `roleOrRoles`: roles chosen at sign-up. The server creates a new
 * account with them, or adds any missing ones to an existing account.
 * Sent as `roles[]` (plus legacy `role` = first choice).
 */
export async function telegramLogin(
  payload: TelegramAuthPayload | { id_token: string } | { init_data: string },
  roleOrRoles?: SignupRole | SignupRole[],
  options?: { link?: boolean }
): Promise<{ user: ApiUser; isNewUser: boolean }> {
  const roles = roleOrRoles
    ? [...new Set(Array.isArray(roleOrRoles) ? roleOrRoles : [roleOrRoles])]
    : []
  const { data, error } = await supabase.functions.invoke<TelegramAuthResponse>(
    'telegram-auth',
    {
      body: {
        ...payload,
        ...(roles.length ? { roles, role: roles[0] } : {}),
        // Settings "Link Telegram": attach this Telegram id to the
        // signed-in (e.g. Google) account instead of switching accounts.
        ...(options?.link ? { link: true } : {}),
      },
    }
  )
  if (error || !data?.token_hash) {
    let message = data?.error || ''
    let code = (data as { code?: string } | null)?.code
    // FunctionsHttpError carries the JSON body on error.context.
    const context = (error as { context?: Response } | null)?.context
    if (!message && context && typeof context.json === 'function') {
      try {
        const body = (await context.clone().json()) as {
          error?: string
          code?: string
        }
        message = body.error || ''
        code = body.code
      } catch {
        // fall through to generic message
      }
    }
    throw new ApiAuthError(
      context?.status ?? 401,
      message || 'Telegram sign-in failed. Please try again.',
      code
    )
  }

  const { data: session, error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: data.token_hash,
    type: 'magiclink',
  })
  if (verifyError || !session.user) {
    throw new ApiAuthError(
      verifyError?.status ?? 401,
      'Telegram sign-in failed. Please try again.'
    )
  }
  const user = await toApiUser(session.user)
  // Prefer the roles the server reports (it just applied the chosen
  // ones); the profile read in toApiUser is the fallback.
  const serverRoles = data.user?.roles ?? data.roles
  if (Array.isArray(serverRoles) && serverRoles.length > 0) {
    user.roles = [...new Set(serverRoles.filter(Boolean))]
    user.role = user.roles[0]
  }
  recordSignInFinished()
  return {
    user,
    isNewUser: Boolean(data.is_new_user),
  }
}

/**
 * Mini App auto sign-in. Tries link-first so a Google/manual session
 * already in the Mini App gains this Telegram id on the SAME account.
 * If that Telegram id already belongs to a different Abqi account
 * (409 telegram_already_linked — e.g. a stale session from another
 * account), that is not a dead end: retry without link and sign in
 * as the Telegram account itself. Every other error (role_required,
 * disabled, unverified, …) keeps its exact message/code.
 */
export async function miniAppTelegramLogin(
  initData: string,
  roleOrRoles?: SignupRole | SignupRole[]
): Promise<{ user: ApiUser; isNewUser: boolean }> {
  try {
    return await telegramLogin({ init_data: initData }, roleOrRoles, {
      link: true,
    })
  } catch (err) {
    if (err instanceof ApiAuthError && err.code === 'telegram_already_linked') {
      return telegramLogin({ init_data: initData }, roleOrRoles)
    }
    throw err
  }
}

/** Sign out (clears the Supabase session). */
export async function apiLogout(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) {
    throw new ApiAuthError(
      error.status ?? 400,
      error.message || 'Could not sign out.'
    )
  }
}

/** Map an auth user onto the snapshot shape `useAuthStore` persists. */
export function toAuthUser(user: ApiUser, onboardingCompleted = true) {
  return {
    accountNo: String(user.id).slice(0, 8).toUpperCase(),
    email: user.email,
    name: user.name,
    // Auth store role is string[]: [primary, ...additional] held roles.
    role: user.roles?.length ? [...user.roles] : [user.role],
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    onboardingCompleted,
  }
}

/** Username + password login for admin-created accounts. No code/2-step. */
export async function usernameLogin(
  username: string,
  password: string
): Promise<ApiUser> {
  const u = username.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(u))
    throw new ApiAuthError(400, 'Enter a valid username')
  recordSignInStarted()
  const { data, error } = await supabase.auth.signInWithPassword({
    email: `${u}@accounts.abqi.org.et`,
    password,
  })
  if (error || !data.user)
    throw new ApiAuthError(401, 'Wrong username or password')
  const user = await toApiUser(data.user)
  recordSignInFinished()
  return user
}

/** Set a new password (first-login forced change) and clear the flag. */
export async function changeOwnPassword(newPassword: string): Promise<void> {
  if (newPassword.length < 8)
    throw new ApiAuthError(400, 'Password must be at least 8 characters')
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  })
  if (error || !data.user)
    throw new ApiAuthError(400, error?.message || 'Could not change password')
  const { error: clearError } = await supabase.rpc('complete_password_change')
  if (clearError) throw new ApiAuthError(400, clearError.message)
}

// --- Retired email paths ---------------------------------------------------
// Kept as explicit, honest stubs so any stale import fails loudly instead of
// silently doing email auth. The UI no longer calls these.

function emailAuthRetired(): never {
  throw new ApiAuthError(
    410,
    'Email sign-in is no longer available. Please sign in with Telegram.'
  )
}

/** @deprecated Email signup removed — Telegram only. */
export async function apiSignup(..._args: unknown[]): Promise<void> {
  emailAuthRetired()
}

/** @deprecated Email code verification removed — Telegram only. */
export async function apiVerify(..._args: unknown[]): Promise<ApiUser | null> {
  emailAuthRetired()
}

/** @deprecated Email code resend removed — Telegram only. */
export async function apiResend(..._args: unknown[]): Promise<void> {
  emailAuthRetired()
}

/** @deprecated Email/password login removed — Telegram only. */
export async function apiLogin(..._args: unknown[]): Promise<ApiUser> {
  emailAuthRetired()
}

/** @deprecated Password reset removed — Telegram only. */
export async function apiForgot(..._args: unknown[]): Promise<void> {
  emailAuthRetired()
}

/** @deprecated Password reset removed — Telegram only. */
export async function apiReset(..._args: unknown[]): Promise<ApiUser | null> {
  emailAuthRetired()
}
