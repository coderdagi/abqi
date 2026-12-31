import { fetchCurrentUser, toAuthUser } from './api-auth'
import { syncAuthFromApiSession } from './auth-sync'
import { supabase } from './supabase'
import { useAuthStore } from '@/stores/auth-store'

const KEY = 'abqi-impersonation'

export interface Impersonation {
  targetId: string
  name: string
  role: string
  expires: string
  ownerAccess: string
  ownerRefresh: string
  wasDisabled?: boolean
  mustChange?: boolean
  expired?: boolean
}

/**
 * Stored impersonation, returned even after expiry so Exit (and the
 * server-side re-ban of a disabled account) stays reachable.
 */
export function getImpersonation(): Impersonation | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    if (!v?.targetId) return null
    return { ...v, expired: !(new Date(v.expires) > new Date()) }
  } catch {
    return null
  }
}

const GENERIC = /non-2xx|failed to send a request/i

/**
 * Friendly message from a failed Edge Function call. supabase-js wraps
 * non-2xx responses in FunctionsHttpError whose message is generic
 * ("Edge Function returned a non-2xx status code"); the server's JSON
 * { error, code } body rides on error.context.
 */
export async function functionErrorMessage(
  error: unknown,
  data: unknown,
  fallback: string
): Promise<string> {
  const exact = (b: { error?: string; code?: string; detail?: string } | null) =>
    b?.error
      ? `${b.error}${b.code ? ` (${b.code})` : ''}${b.detail ? `: ${b.detail}` : ''}`
      : null
  const fromData = exact(data as { error?: string; code?: string; detail?: string } | null)
  if (fromData) return fromData
  const context = (error as { context?: Response } | null)?.context
  if (context && typeof context.json === 'function') {
    try {
      const body = (await context.clone().json()) as {
        error?: string
        code?: string
        detail?: string
      }
      // verify_jwt gateway rejects before the function runs.
      if (body?.code?.startsWith('UNAUTHORIZED')) return 'Sign in required'
      const msg = exact(body)
      if (msg) return msg
    } catch {
      // not JSON — fall through
    }
  }
  const status = (context as Response | undefined)?.status
  if (status) return `Sign-in-as service error (HTTP ${status})`
  const message = error instanceof Error ? error.message : ''
  return message && !GENERIC.test(message) ? message : fallback
}

export async function signInAs(userId: string) {
  const { data: sess } = await supabase.auth.getSession()
  const owner = sess.session
  if (!owner) throw new Error('Sign in required')
  const { data, error } = await supabase.functions.invoke(
    'owner-impersonate',
    { body: { action: 'start', user_id: userId } }
  )
  if (error || !data?.token_hash) {
    throw new Error(
      await functionErrorMessage(
        error,
        data,
        'Could not sign in as this user. Please try again.'
      )
    )
  }
  sessionStorage.setItem(
    KEY,
    JSON.stringify({
      targetId: data.target.id,
      name: data.target.name,
      role: data.target.role,
      expires: data.expires,
      ownerAccess: owner.access_token,
      ownerRefresh: owner.refresh_token,
      wasDisabled: data.was_disabled === true,
      mustChange: data.must_change === true,
    })
  )
  const { error: ve } = await supabase.auth.verifyOtp({
    type: 'magiclink',
    token_hash: data.token_hash,
  })
  if (ve) {
    // Roll back server-side too: a disabled account was temporarily
    // unbanned for this, and must not stay unbanned.
    try {
      await supabase.functions.invoke('owner-impersonate', {
        body: { action: 'exit', user_id: userId },
      })
    } catch {
      // expiry cron re-bans as a backstop
    }
    sessionStorage.removeItem(KEY)
    throw new Error(`Sign-in link rejected: ${ve.message}`)
  }
  // Point the UI snapshot at the target, not the owner. A must-change
  // password flag is NOT forced here (that gate lives in the sign-in
  // form), so the owner never sets the user's password; the flag stays
  // for the user's own first login.
  try {
    const me = await fetchCurrentUser()
    if (me) useAuthStore.getState().auth.setUser(toAuthUser(me))
  } catch {
    // snapshot refresh is best-effort; DB session is already the target
  }
  window.location.assign('/dashboard')
}

export async function exitImpersonation() {
  const imp = getImpersonation()
  try {
    await supabase.functions.invoke('owner-impersonate', {
      body: { action: 'exit' },
    })
  } catch {
    // restore anyway; expiry cron re-bans a disabled account
  }
  sessionStorage.removeItem(KEY)
  if (imp?.ownerAccess && imp?.ownerRefresh) {
    const { error } = await supabase.auth.setSession({
      access_token: imp.ownerAccess,
      refresh_token: imp.ownerRefresh,
    })
    if (!error) {
      await syncAuthFromApiSession()
      window.location.assign('/admin/users')
      return
    }
  }
  useAuthStore.getState().auth.reset()
  await supabase.auth.signOut({ scope: 'local' })
  window.location.assign('/sign-in')
}
