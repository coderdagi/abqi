/**
 * Auth client for the Abqi API (`server/` — Express + MySQL on Plesk).
 *
 * This replaces Supabase Auth. The session lives in an httpOnly cookie the
 * server sets on login/verify; the browser never sees or stores a token, so
 * every request sends `credentials: 'include'` and the UI keeps only a
 * display snapshot of the user (see `src/lib/auth-sync.ts`).
 *
 * Base URL: `VITE_API_BASE_URL` is the API *origin* (no trailing `/api`),
 * e.g. `https://abqi.org.et`. Leave it empty when the SPA and the API are
 * served from the same origin (the Plesk deployment, and local dev where
 * Vite proxies `/api` to the API server).
 */

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
).replace(/\/+$/, '')

export type SignupRole = 'learner' | 'parent' | 'teacher'

export interface ApiUser {
  id: string | number
  name: string
  email: string
  role: string
}

/** An auth request that failed — `status` is 0 when the server was unreachable. */
export class ApiAuthError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiAuthError'
    this.status = status
  }
}

async function request(path: string, body?: unknown): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}/api/auth${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'include',
      headers:
        body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiAuthError(
      0,
      'Could not reach the server. Check your connection and try again.'
    )
  }

  const text = await res.text().catch(() => '')
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    const serverMessage =
      data && typeof data === 'object'
        ? ((data as { error?: unknown }).error ??
          (data as { message?: unknown }).message)
        : undefined
    throw new ApiAuthError(
      res.status,
      typeof serverMessage === 'string' && serverMessage
        ? serverMessage
        : `Request failed (${res.status}). Please try again.`
    )
  }

  return data
}

/**
 * Pull the user out of an auth response. `GET /api/auth/me` returns
 * `{ user: { id, name, email, role } }`; accept that shape (or a bare user
 * object) from login/verify/reset too, and treat anything else as "no user
 * in this response" rather than guessing.
 */
function extractUser(data: unknown): ApiUser | null {
  if (!data || typeof data !== 'object') return null
  const candidate = 'user' in data ? (data as { user?: unknown }).user : data
  if (!candidate || typeof candidate !== 'object') return null
  const { id, name, email, role } = candidate as Record<string, unknown>
  if (
    (typeof id !== 'string' && typeof id !== 'number') ||
    typeof email !== 'string' ||
    !email
  ) {
    return null
  }
  return {
    id,
    email,
    name: typeof name === 'string' && name ? name : email.split('@')[0],
    role: typeof role === 'string' && role ? role : 'learner',
  }
}

/**
 * The signed-in user from the session cookie, or `null` when there is no
 * session (401, or a `{ user: null }` body). Network/server failures throw
 * `ApiAuthError` so callers can tell "signed out" apart from "unknown".
 */
export async function fetchCurrentUser(): Promise<ApiUser | null> {
  try {
    return extractUser(await request('/me'))
  } catch (err) {
    if (err instanceof ApiAuthError && err.status === 401) return null
    throw err
  }
}

/** Create the account and email a 6-digit verification code. No session yet. */
export async function apiSignup(input: {
  name: string
  email: string
  password: string
  role: SignupRole
}): Promise<void> {
  await request('/signup', input)
}

/**
 * Verify the signup code. Returns the user when the server also started a
 * session (cookie set); `null` when the email is verified but the user
 * still has to sign in.
 */
export async function apiVerify(
  email: string,
  code: string
): Promise<ApiUser | null> {
  const user = extractUser(await request('/verify', { email, code }))
  return user ?? fetchCurrentUser()
}

/** Send a fresh signup verification code. */
export async function apiResend(email: string): Promise<void> {
  await request('/resend', { email })
}

/** Sign in; the server sets the httpOnly session cookie. */
export async function apiLogin(
  email: string,
  password: string
): Promise<ApiUser> {
  const user =
    extractUser(await request('/login', { email, password })) ??
    (await fetchCurrentUser())
  if (!user) {
    throw new ApiAuthError(
      401,
      'Signed in, but the server did not return your account. Please try again.'
    )
  }
  return user
}

/** Sign out; the server clears the session cookie. */
export async function apiLogout(): Promise<void> {
  await request('/logout', {})
}

/** Email a 6-digit password-reset code. */
export async function apiForgot(email: string): Promise<void> {
  await request('/forgot', { email })
}

/**
 * Set a new password with the reset code. Returns the user when the server
 * also started a session; `null` when the user still has to sign in.
 */
export async function apiReset(
  email: string,
  code: string,
  password: string
): Promise<ApiUser | null> {
  const user = extractUser(await request('/reset', { email, code, password }))
  return user ?? fetchCurrentUser()
}

/**
 * Map an API user onto the snapshot shape `useAuthStore` persists. `exp` is
 * only a display-snapshot horizon — the real session expiry is enforced by
 * the server-side cookie, which JavaScript cannot read.
 */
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
