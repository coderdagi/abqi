/** owner-impersonate — ONLY the one fixed owner signs in as a teacher/student/parent.
 *
 * ZERO dependencies on purpose: v3 imported jsr:@supabase/supabase-js and the
 * deployed bundle had no JSR manifest, so every call died at worker boot
 * ("JSR package manifest ... --no-remote is specified", OPTIONS 503) before
 * any handler code ran. Plain fetch to Auth Admin + PostgREST cannot boot-fail.
 *
 * start: audit, set app_metadata impersonated_by+expiry on target, return a
 * one-time magiclink token_hash (no email). Disabled and must-change-password
 * accounts ARE allowed: disabled is temporarily unbanned and re-banned on
 * exit (or by expire_impersonations() cron after 30 min). Owner target always
 * refused. DB is_staff() is false while impersonating, so payment approval +
 * teacher verification decisions stay blocked.
 *
 * Every failure returns JSON { error, code, detail? } — detail is the exact
 * upstream message (owner-only surface), never a bare generic.
 */
const ORIGINS = new Set([
  'https://abqi.org.et',
  'https://www.abqi.org.et',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])
const cors = (o: string | null) => ({
  'Access-Control-Allow-Origin': o && ORIGINS.has(o) ? o : 'https://abqi.org.et',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  Vary: 'Origin',
})
const json = (o: string | null, s: number, b: Record<string, unknown>) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...cors(o), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REBAN = '876000h'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const svc = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
}

async function call(
  path: string,
  init: RequestInit & { headers?: Record<string, string> } = {}
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: { ...svc, ...(init.headers ?? {}) },
  })
  const text = await res.text()
  let body: any = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = { message: text.slice(0, 300) }
  }
  return { status: res.status, body }
}
const upstream = (b: any) =>
  String(b?.msg ?? b?.message ?? b?.error_description ?? b?.error ?? 'unknown').slice(0, 300)

async function profile(id: string, select: string) {
  const { status, body } = await call(
    `/rest/v1/profiles?id=eq.${id}&select=${select}&limit=1`
  )
  if (status >= 300) throw new Error(`profiles ${status}: ${upstream(body)}`)
  return Array.isArray(body) ? (body[0] ?? null) : null
}
async function audit(
  action: string,
  actor: string,
  target: string,
  detail: Record<string, unknown> = {}
) {
  const { status, body } = await call('/rest/v1/admin_audit_log', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ actor_id: actor, action, target_id: target, detail }),
  })
  if (status >= 300)
    console.error(JSON.stringify({ event: 'audit_failed', action, status, detail: upstream(body) }))
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  try {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) })
    if (req.method !== 'POST')
      return json(origin, 405, { error: 'Method not allowed', code: 'method_not_allowed' })

    const blocked = async (
      status: number,
      code: string,
      error: string,
      actor: string,
      target: string,
      detail?: string
    ) => {
      console.error(JSON.stringify({ event: 'impersonation_blocked', code, status, detail }))
      await audit('blocked_impersonation', actor, target, { reason: code, detail })
      return json(origin, status, { error, code, ...(detail ? { detail } : {}) })
    }

    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!token) return json(origin, 401, { error: 'Sign in required', code: 'sign_in_required' })
    const me = await call('/auth/v1/user', { headers: { Authorization: `Bearer ${token}` } })
    if (me.status >= 300 || !me.body?.id)
      return json(origin, 401, {
        error: 'Sign in required',
        code: 'sign_in_required',
        detail: upstream(me.body),
      })
    const caller = me.body

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return json(origin, 400, { error: 'Invalid request', code: 'invalid_request' })
    }
    const action = String(body.action ?? 'start')

    if (action === 'exit') {
      const meta = (caller.app_metadata ?? {}) as Record<string, unknown>
      const by = typeof meta.impersonated_by === 'string' ? meta.impersonated_by : null
      const cp = await profile(caller.id, 'role')
      if (!by && cp?.role !== 'owner')
        return blocked(403, 'not_impersonating', 'Not impersonating', caller.id, caller.id)
      const targetId = by ? caller.id : String(body.user_id ?? '')
      if (!UUID.test(targetId))
        return json(origin, 400, { error: 'Invalid user', code: 'invalid_user' })
      const tu = await call(`/auth/v1/admin/users/${targetId}`)
      const tm = { ...((tu.body?.app_metadata ?? {}) as Record<string, unknown>) }
      const wasDisabled = tm.impersonation_was_disabled === true
      delete tm.impersonated_by
      delete tm.impersonation_expires
      delete tm.impersonation_was_disabled
      delete tm.impersonation_must_change
      const ue = await call(`/auth/v1/admin/users/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify({
          app_metadata: tm,
          ...(wasDisabled ? { ban_duration: REBAN } : {}),
        }),
      })
      if (ue.status >= 300)
        return blocked(
          500,
          'could_not_exit',
          'Could not end impersonation cleanly',
          by ?? caller.id,
          targetId,
          upstream(ue.body)
        )
      await audit('impersonation_ended', by ?? caller.id, targetId, {
        via: 'web',
        was_disabled: wasDisabled,
        rebanned: wasDisabled,
      })
      return json(origin, 200, { ok: true, rebanned: wasDisabled })
    }

    if (action !== 'start')
      return json(origin, 400, { error: 'Unknown action', code: 'unknown_action' })

    const targetId = String(body.user_id ?? '')
    const auditTarget = UUID.test(targetId) ? targetId : caller.id
    const cp = await profile(caller.id, 'role,is_disabled')
    if (!cp || cp.is_disabled || cp.role !== 'owner')
      return blocked(403, 'owner_only', 'Owner only', caller.id, auditTarget)
    if (!UUID.test(targetId))
      return blocked(400, 'invalid_user', 'Invalid user', caller.id, auditTarget)
    if (targetId === caller.id)
      return blocked(400, 'self', 'You are already signed in as yourself', caller.id, targetId)

    const target = await profile(
      targetId,
      'id,email,name,role,additional_roles,username,is_disabled,must_change_password'
    )
    if (!target) return blocked(404, 'user_not_found', 'User not found', caller.id, targetId)
    if (target.role === 'owner')
      return blocked(403, 'owner_target', 'Owner cannot be impersonated or changed', caller.id, targetId)
    const held = [
      target.role,
      ...(Array.isArray(target.additional_roles) ? target.additional_roles : []),
    ]
    if (!held.some((r) => ['learner', 'parent', 'teacher'].includes(r)))
      return blocked(403, 'role_not_allowed', 'Only teacher, student or parent', caller.id, targetId)

    const tu = await call(`/auth/v1/admin/users/${targetId}`)
    if (tu.status >= 300 || !tu.body?.id)
      return blocked(500, 'auth_user_missing', 'Auth user not found', caller.id, targetId, upstream(tu.body))
    const email = tu.body.email || target.email
    if (!email)
      return blocked(400, 'no_signin_email', 'User has no sign-in email', caller.id, targetId)

    const bannedUntil = tu.body.banned_until as string | undefined
    const wasDisabled =
      target.is_disabled === true || Boolean(bannedUntil && new Date(bannedUntil) > new Date())
    const mustChange = target.must_change_password === true
    const expires = new Date(Date.now() + 30 * 60_000).toISOString()
    const before = { ...((tu.body.app_metadata ?? {}) as Record<string, unknown>) }
    const tm = {
      ...before,
      impersonated_by: caller.id,
      impersonation_expires: expires,
      impersonation_was_disabled: wasDisabled,
      impersonation_must_change: mustChange,
    }
    const ue = await call(`/auth/v1/admin/users/${targetId}`, {
      method: 'PUT',
      body: JSON.stringify({
        app_metadata: tm,
        ...(wasDisabled ? { ban_duration: 'none' } : {}),
      }),
    })
    if (ue.status >= 300)
      return blocked(500, 'could_not_start', 'Could not prepare sign-in', caller.id, targetId, upstream(ue.body))

    const link = await call('/auth/v1/admin/generate_link', {
      method: 'POST',
      body: JSON.stringify({ type: 'magiclink', email }),
    })
    const tokenHash = link.body?.hashed_token ?? link.body?.properties?.hashed_token
    if (link.status >= 300 || !tokenHash) {
      await call(`/auth/v1/admin/users/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify({
          app_metadata: before,
          ...(wasDisabled ? { ban_duration: REBAN } : {}),
        }),
      })
      return blocked(500, 'link_failed', 'Could not create sign-in link', caller.id, targetId, upstream(link.body))
    }

    await audit('impersonation_started', caller.id, targetId, {
      via: 'web',
      roles: held,
      expires,
      was_disabled: wasDisabled,
      must_change: mustChange,
    })
    return json(origin, 200, {
      token_hash: tokenHash,
      target: { id: targetId, name: target.name, role: target.role, roles: held, username: target.username },
      expires,
      was_disabled: wasDisabled,
      must_change: mustChange,
    })
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e)
    console.error(JSON.stringify({ event: 'impersonation_error', message: detail }))
    return json(origin, 500, { error: 'Sign-in-as failed', code: 'server_error', detail })
  }
})
