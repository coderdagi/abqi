/** owner-impersonate — ONLY the one fixed owner signs in as a teacher/student/parent.
 *
 * start: audit, set app_metadata impersonated_by+expiry on target, return a
 * one-time magiclink token_hash (no email). Disabled (is_disabled/banned) and
 * must-change-password accounts ARE allowed: a disabled account is temporarily
 * unbanned (ban_duration 'none') with impersonation_was_disabled stored in
 * app_metadata, and re-banned on exit — or by the expire_impersonations()
 * cron after the 30-minute expiry if Exit never happens. The
 * must_change_password flag is left untouched; the forced-change gate lives
 * in the sign-in form, so an impersonation session never sets the user's
 * password. Owner target always refused. DB is_staff() is false while the
 * impersonation claim is active, so payment approval + teacher verification
 * decisions stay blocked.
 *
 * Every failure returns JSON { error, code } (never a bare non-2xx) and
 * blocked starts are audit-logged with the reason code.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const ORIGINS = new Set([
  'https://abqi.org.et',
  'https://www.abqi.org.et',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])
const cors = (o: string | null) => ({
  'Access-Control-Allow-Origin': o && ORIGINS.has(o) ? o : 'https://abqi.org.et',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  Vary: 'Origin',
})
const json = (o: string | null, s: number, b: Record<string, unknown>) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...cors(o), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REBAN = '876000h' // ~100 years, matching the admin Disable ban

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  try {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) })
    if (req.method !== 'POST')
      return json(origin, 405, { error: 'Method not allowed', code: 'method_not_allowed' })

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } }
    )
    const audit = async (
      action: string,
      actor: string,
      target: string,
      detail: Record<string, unknown> = {}
    ) => {
      try {
        await admin.from('admin_audit_log').insert({
          actor_id: actor,
          action,
          target_id: target,
          detail,
        })
      } catch (e) {
        console.error(JSON.stringify({ event: 'audit_failed', action, message: String(e) }))
      }
    }
    const blocked = async (
      status: number,
      code: string,
      error: string,
      actor: string,
      target: string
    ) => {
      console.error(JSON.stringify({ event: 'impersonation_blocked', code, status }))
      await audit('blocked_impersonation', actor, target, { reason: code })
      return json(origin, status, { error, code })
    }

    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!token)
      return json(origin, 401, { error: 'Sign in required', code: 'sign_in_required' })
    const { data: cd, error: ce } = await admin.auth.getUser(token)
    if (ce || !cd.user)
      return json(origin, 401, { error: 'Sign in required', code: 'sign_in_required' })
    const caller = cd.user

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
      const { data: cp } = await admin
        .from('profiles')
        .select('role')
        .eq('id', caller.id)
        .maybeSingle()
      if (!by && cp?.role !== 'owner')
        return blocked(403, 'not_impersonating', 'Not impersonating', caller.id, caller.id)
      const targetId = by ? caller.id : String(body.user_id ?? '')
      if (!UUID.test(targetId))
        return json(origin, 400, { error: 'Invalid user', code: 'invalid_user' })
      const { data: tu } = await admin.auth.admin.getUserById(targetId)
      const tm = { ...((tu?.user?.app_metadata ?? {}) as Record<string, unknown>) }
      const wasDisabled = tm.impersonation_was_disabled === true
      delete tm.impersonated_by
      delete tm.impersonation_expires
      delete tm.impersonation_was_disabled
      delete tm.impersonation_must_change
      const { error: ue } = await admin.auth.admin.updateUserById(targetId, {
        app_metadata: tm,
        ...(wasDisabled ? { ban_duration: REBAN } : {}),
      })
      if (ue) {
        console.error(JSON.stringify({ event: 'impersonation_exit_failed', code: 'could_not_exit' }))
        await audit('impersonation_exit_failed', by ?? caller.id, targetId, {
          reason: 'could_not_exit',
          was_disabled: wasDisabled,
        })
        return json(origin, 500, {
          error: 'Could not end impersonation cleanly',
          code: 'could_not_exit',
        })
      }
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
    const { data: cp } = await admin
      .from('profiles')
      .select('role,is_disabled')
      .eq('id', caller.id)
      .maybeSingle()
    if (!cp || cp.is_disabled || cp.role !== 'owner')
      return blocked(403, 'owner_only', 'Owner only', caller.id, auditTarget)
    if (!UUID.test(targetId))
      return blocked(400, 'invalid_user', 'Invalid user', caller.id, auditTarget)
    if (targetId === caller.id)
      return blocked(400, 'self', 'You are already signed in as yourself', caller.id, targetId)

    const { data: target } = await admin
      .from('profiles')
      .select('id,email,name,role,additional_roles,username,is_disabled,must_change_password')
      .eq('id', targetId)
      .maybeSingle()
    if (!target)
      return blocked(404, 'user_not_found', 'User not found', caller.id, targetId)
    if (target.role === 'owner')
      return blocked(
        403,
        'owner_target',
        'Owner cannot be impersonated or changed',
        caller.id,
        targetId
      )
    const held = [
      target.role,
      ...(Array.isArray(target.additional_roles) ? target.additional_roles : []),
    ]
    if (!held.some((r) => ['learner', 'parent', 'teacher'].includes(r)))
      return blocked(
        403,
        'role_not_allowed',
        'Only teacher, student or parent',
        caller.id,
        targetId
      )

    const { data: tu, error: tue } = await admin.auth.admin.getUserById(targetId)
    if (tue || !tu?.user)
      return blocked(500, 'auth_user_missing', 'Could not sign in as this user', caller.id, targetId)
    const email = tu.user.email || target.email
    if (!email)
      return blocked(400, 'no_signin_email', 'User has no sign-in email', caller.id, targetId)

    const bannedUntil = (tu.user as { banned_until?: string }).banned_until
    const wasDisabled =
      target.is_disabled === true ||
      Boolean(bannedUntil && new Date(bannedUntil) > new Date())
    const mustChange = target.must_change_password === true
    const expires = new Date(Date.now() + 30 * 60_000).toISOString()
    const before = { ...((tu.user.app_metadata ?? {}) as Record<string, unknown>) }
    const tm = {
      ...before,
      impersonated_by: caller.id,
      impersonation_expires: expires,
      impersonation_was_disabled: wasDisabled,
      impersonation_must_change: mustChange,
    }
    const { error: ue } = await admin.auth.admin.updateUserById(targetId, {
      app_metadata: tm,
      ...(wasDisabled ? { ban_duration: 'none' } : {}),
    })
    if (ue)
      return blocked(500, 'could_not_start', 'Could not sign in as this user', caller.id, targetId)

    const { data: link, error: le } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    })
    const tokenHash = link?.properties?.hashed_token
    if (le || !tokenHash) {
      // Roll back the temporary unban/metadata before reporting failure.
      await admin.auth.admin.updateUserById(targetId, {
        app_metadata: before,
        ...(wasDisabled ? { ban_duration: REBAN } : {}),
      })
      return blocked(500, 'link_failed', 'Could not sign in as this user', caller.id, targetId)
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
      target: {
        id: targetId,
        name: target.name,
        role: target.role,
        roles: held,
        username: target.username,
      },
      expires,
      was_disabled: wasDisabled,
      must_change: mustChange,
    })
  } catch (e) {
    console.error(
      JSON.stringify({ event: 'impersonation_error', message: e instanceof Error ? e.message : String(e) })
    )
    return json(origin, 500, {
      error: 'Could not sign in as this user. Please try again.',
      code: 'server_error',
    })
  }
})
