/**
 * Return-to-app handoff for the Expo Android app.
 *
 * The app opens https://abqi.org.et/sign-in?app_return=abqi://auth-callback
 * in the device browser and listens for that deep link. After a
 * successful web sign-in (Telegram, Google, or admin username/password)
 * we send the browser to the deep link with the Supabase session in the
 * fragment, where the app's AuthProvider calls setSession().
 *
 * Security: ONLY the exact `abqi://auth-callback` value is honoured —
 * no exp://, no other scheme/host/path, no extra query/fragment. Any
 * other app_return value is ignored and sign-in continues on the web,
 * so this can never be turned into an open redirect that leaks a
 * session to a third party.
 */
import { supabase } from '@/lib/supabase'

export const APP_RETURN_URL = 'abqi://auth-callback'

const STORAGE_KEY = 'abqi_app_return'

/** Exact-whitelist parse of an `app_return` search string. */
export function appReturnFromSearch(search: string): string | null {
  const value = new URLSearchParams(
    search.startsWith('?') ? search.slice(1) : search
  ).get('app_return')
  return value === APP_RETURN_URL ? value : null
}

/**
 * The app_return for this tab, if any. A valid value in the URL is
 * remembered in sessionStorage so it survives the steps between
 * landing and finishing sign-in: role choice for a brand-new user,
 * a forced password change, and the Google full-page redirect away
 * and back to /sign-in (which drops the query string).
 */
export function currentAppReturn(): string | null {
  if (typeof window === 'undefined') return null
  const fromUrl = appReturnFromSearch(window.location.search)
  if (fromUrl) {
    try {
      sessionStorage.setItem(STORAGE_KEY, fromUrl)
    } catch {
      // Private mode etc. — the URL value still works for this page.
    }
    return fromUrl
  }
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY)
    return stored === APP_RETURN_URL ? stored : null
  } catch {
    return null
  }
}

function clearAppReturn() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear.
  }
}

/** Deep link carrying the session in the fragment (never the query). */
export function buildAppReturnRedirect(session: {
  access_token: string
  refresh_token: string
}): string {
  const fragment = new URLSearchParams({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  })
  return `${APP_RETURN_URL}#${fragment.toString()}`
}

interface AppReturnDeps {
  search?: string
  getSession?: () => Promise<{
    data: {
      session: { access_token: string; refresh_token: string } | null
    }
    error: unknown
  }>
  assign?: (url: string) => void
}

/**
 * If this sign-in came from the app, hand the session back to it.
 * Returns true when the browser is being sent to the app (caller must
 * not navigate anywhere else). Returns false for a normal web sign-in.
 * Throws with a user-facing message when app_return was requested but
 * there is no session to hand back — never a silent dead end.
 */
export async function redirectToAppReturnIfRequested(
  deps: AppReturnDeps = {}
): Promise<boolean> {
  const requested =
    deps.search !== undefined
      ? appReturnFromSearch(deps.search)
      : currentAppReturn()
  if (!requested) return false
  const getSession = deps.getSession ?? (() => supabase.auth.getSession())
  const { data, error } = await getSession()
  const session = data?.session
  if (error || !session?.access_token || !session.refresh_token) {
    throw new Error(
      'Sign-in finished, but no session was found to return to the Abqi app. Please try again.'
    )
  }
  clearAppReturn()
  const assign = deps.assign ?? ((url: string) => window.location.assign(url))
  assign(buildAppReturnRedirect(session))
  return true
}
