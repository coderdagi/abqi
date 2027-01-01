/**
 * Google sign-in — Supabase Auth OAuth provider, alongside Telegram and
 * admin-given username/password. No email code, no 2-step.
 *
 * Flow (web + Mini App external browser): signInWithOAuth('google')
 * redirects to Google, back through Supabase
 * (https://kowdvhqbrgpjoslaulhx.supabase.co/auth/v1/callback) to
 * https://abqi.org.et/sign-in, where detectSessionInUrl creates the
 * session and the sign-in form finishes (role choice for brand-new
 * Google users, straight in for existing/linked accounts).
 *
 * Graceful while disabled: the button only renders when
 * VITE_GOOGLE_ENABLED=true (set in Vercel AFTER the Google provider is
 * enabled in the Supabase dashboard — docs/google-auth.md). If the flag
 * is on but the provider is not, Supabase returns an error in the
 * redirect URL and parseGoogleReturnError() turns it into a friendly
 * "not switched on yet" message instead of a dead end.
 *
 * Account linking:
 *   - Same verified email as an existing account: Supabase Auth links
 *     the Google identity to that user automatically (same profile,
 *     roles and telegram_id kept; the owner can never be duplicated).
 *   - Existing Telegram/manual account: sign in first, then Settings →
 *     Account → "Link Google" (linkIdentity, manual linking enabled in
 *     Supabase Auth settings). Same user id, no duplicate account.
 */
import { recordSignInStarted } from '@/lib/funnel'
import { supabase } from '@/lib/supabase'
import { ApiAuthError, type SignupRole } from '@/lib/api-auth'

/** True only when the owner switched Google on (Vercel env, after the
 *  Supabase Google provider is enabled). Default: hidden. */
export function isGoogleEnabled(): boolean {
  return (
    (import.meta.env.VITE_GOOGLE_ENABLED as string | undefined)
      ?.trim()
      .toLowerCase() === 'true'
  )
}

/** Where Supabase sends the browser back after Google. Must be in the
 *  Supabase Auth redirect allow list (docs/google-auth.md). */
export function googleRedirectTo(): string {
  const configured = (
    import.meta.env.VITE_GOOGLE_REDIRECT_URL as string | undefined
  )?.trim()
  if (configured) return configured
  return `${window.location.origin}/sign-in`
}

const ROLES_KEY = 'abqi_google_roles'
const LINK_KEY = 'abqi_google_link'
const STARTED_KEY = 'abqi_google_started'

function store(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Private mode etc. — the return handler still works, it just asks
    // for roles again instead of applying the pre-chosen ones.
  }
}

function take(key: string): string | null {
  try {
    const value = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    return value
  } catch {
    return null
  }
}

/**
 * Start Google sign-in (full-page redirect). `roles` are the sign-up
 * page's pre-chosen roles; they are applied on return if this turns
 * out to be a brand-new account, and ignored for existing accounts.
 */
export async function googleLogin(roles?: SignupRole[]): Promise<void> {
  recordSignInStarted()
  if (roles?.length) store(ROLES_KEY, JSON.stringify(roles))
  store(STARTED_KEY, '1')
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: googleRedirectTo(),
      queryParams: { prompt: 'select_account' },
    },
  })
  if (error) {
    take(STARTED_KEY)
    throw new ApiAuthError(
      error.status ?? 400,
      'Google sign-in is not switched on yet. Use Telegram or your username, or call 0995270894.'
    )
  }
}

/**
 * Link Google to the currently signed-in account (Telegram/manual/
 * owner). Same user id and profile — this is how an existing account
 * gains Google sign-in without creating a duplicate.
 */
export async function linkGoogleIdentity(): Promise<void> {
  store(LINK_KEY, '1')
  store(STARTED_KEY, '1')
  const { error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo: googleRedirectTo() },
  })
  if (error) {
    take(LINK_KEY)
    take(STARTED_KEY)
    throw new ApiAuthError(
      error.status ?? 400,
      error.message?.toLowerCase().includes('manual linking')
        ? 'Google linking is not switched on yet. The owner must enable manual linking in Supabase Auth settings.'
        : 'Could not link Google. Please try again, or call 0995270894.'
    )
  }
}

/** Providers linked to the signed-in account, e.g. ['google', 'email']. */
export async function linkedProviders(): Promise<string[]> {
  const { data, error } = await supabase.auth.getUserIdentities()
  if (error || !data) return []
  return data.identities.map((identity) => identity.provider)
}

export interface GoogleReturn {
  /** We started a Google flow in this tab (or the URL carries a session). */
  isReturn: boolean
  /** This return was a Settings "Link Google", not a fresh sign-in. */
  isLink: boolean
  /** Roles pre-chosen on the sign-up page, if any. */
  roles: SignupRole[]
  /** Friendly error when Google/Supabase sent one back, else null. */
  error: string | null
}

/**
 * Inspect the current URL for a Google OAuth return (success markers or
 * an error) and consume the sessionStorage flags set before redirect.
 * Call once on the sign-in page; cleans error params from the URL.
 */
export function parseGoogleReturn(): GoogleReturn {
  const url = new URL(window.location.href)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const param = (name: string) =>
    url.searchParams.get(name) ?? hash.get(name)

  const errorCode = param('error_code') ?? param('error')
  const errorDescription = param('error_description')
  let error: string | null = null
  if (errorCode) {
    error =
      errorCode === 'signup_disabled'
        ? 'New Google sign-ups are not switched on yet. Use Telegram, or call 0995270894.'
        : /provider.*(disabled|not enabled)|unsupported provider/i.test(
              errorDescription ?? ''
            )
          ? 'Google sign-in is not switched on yet. Use Telegram or your username, or call 0995270894.'
          : 'Google sign-in did not finish. Please try again, or use Telegram.'
    for (const name of ['error', 'error_code', 'error_description']) {
      url.searchParams.delete(name)
    }
    url.hash = ''
    window.history.replaceState(null, '', url.toString())
  }

  const started = take(STARTED_KEY) === '1'
  const isLink = take(LINK_KEY) === '1'
  let roles: SignupRole[] = []
  const storedRoles = take(ROLES_KEY)
  if (storedRoles) {
    try {
      const parsed: unknown = JSON.parse(storedRoles)
      if (Array.isArray(parsed)) {
        roles = parsed.filter(
          (r): r is SignupRole =>
            r === 'learner' || r === 'parent' || r === 'teacher'
        )
      }
    } catch {
      roles = []
    }
  }

  const hasSessionMarkers =
    hash.has('access_token') || url.searchParams.has('code')
  return {
    isReturn: started || hasSessionMarkers || error !== null,
    isLink,
    roles,
    error,
  }
}

/**
 * Finish a brand-new Google account: apply the chosen Teacher /
 * Student / Parent roles (multi-select) server-side. The DB refuses
 * owner/admin profiles and accounts that already chose.
 */
export async function completeRoleChoice(
  roles: SignupRole[]
): Promise<{ role: string; roles: string[] }> {
  if (roles.length === 0) {
    throw new ApiAuthError(400, 'Choose Teacher, Student or Parent.')
  }
  const { data, error } = await supabase.rpc('complete_role_choice', {
    p_roles: roles,
  })
  if (error) {
    throw new ApiAuthError(400, error.message || 'Could not save your roles.')
  }
  const result = data as { role?: string; roles?: string[] } | null
  return {
    role: result?.role ?? roles[0],
    roles: result?.roles?.length ? result.roles : roles,
  }
}
