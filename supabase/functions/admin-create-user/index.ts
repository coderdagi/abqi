/**
 * admin-create-user — owner/admin manually creates student/parent/teacher
 * accounts with username + temporary password (shown once to the admin).
 * Actions: create | reset_password | disable | enable.
 * verify_jwt=true; caller must hold admin (primary or additional_roles)
 * or be the owner. Create accepts optional additional_roles[] of self
 * roles (learner/parent/teacher, max 3 incl. primary); admin/owner can
 * never be created or added here -- admin is owner-granted only.
 * Single immutable owner: create never makes owner/admin; reset/disable/
 * enable on the owner account are always refused (and audited), whoever
 * asks. DB trigger protect_single_owner enforces the same at row level.
 * Passwords are generated here, returned once, never stored/logged plaintext.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const ORIGINS = new Set(['https://abqi.org.et','https://www.abqi.org.et','http://localhost:5173','http://127.0.0.1:5173'])
const ROLES = new Set(['learner','parent','teacher'])
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/
const attempts = new Map<string, number[]>()
function limited(k: string) {
  const now = Date.now()
  const r = (attempts.get(k) ?? []).filter(t => now - t < 60_000)
  r.push(now); attempts.set(k, r)
  if (attempts.size > 5000) attempts.clear()
  return r.length > 20
}
function cors(o: string | null) {
  return { 'Access-Control-Allow-Origin': o && ORIGINS.has(o) ? o : 'https://abqi.org.et',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', Vary: 'Origin' }
}
function json(o: string | null, s: number, b: Record<string, unknown>) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...cors(o), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}
function tempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const buf = new Uint8Array(16); crypto.getRandomValues(buf)
  return [...buf].map(b => chars[b % chars.length]).join('')
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors(origin) })
  if (req.method !== 'POST') return json(origin, 405, { error: 'Method not allowed' })
  const url = Deno.env.get('SUPABASE_URL')!, service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, service, { auth: { persistSession: false } })
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json(origin, 401, { error: 'Sign in required' })
  const { data: callerData, error: callerErr } = await admin.auth.getUser(token)
  if (callerErr || !callerData.user) return json(origin, 401, { error: 'Sign in required' })
  const caller = callerData.user
  if (limited(caller.id)) return json(origin, 429, { error: 'Too many requests, wait a minute' })
  const { data: callerProfile } = await admin.from('profiles').select('role,additional_roles,is_disabled').eq('id', caller.id).maybeSingle()
  const callerHeld = callerProfile
    ? [callerProfile.role, ...(Array.isArray(callerProfile.additional_roles) ? callerProfile.additional_roles : [])]
    : []
  if (!callerProfile || callerProfile.is_disabled || !(callerHeld.includes('admin') || callerHeld.includes('owner')))
    return json(origin, 403, { error: 'Admin or owner only' })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json(origin, 400, { error: 'Invalid request' }) }
  const action = String(body.action ?? 'create')
  const audit = async (a: string, targetId: string | null, username: string | null, detail: Record<string, unknown> = {}) => {
    await admin.from('admin_audit_log').insert({ actor_id: caller.id, action: a, target_id: targetId, target_username: username, detail })
  }

  if (action === 'create') {
    const name = String(body.name ?? '').trim()
    const username = String(body.username ?? '').trim().toLowerCase()
    const role = String(body.role ?? 'learner')
    const phone = body.phone ? String(body.phone).trim().slice(0, 32) : null
    if (name.length < 2 || name.length > 100) return json(origin, 400, { error: 'Enter the full name' })
    if (!USERNAME_RE.test(username)) return json(origin, 400, { error: 'Username: 3-32 letters, numbers, . _ -' })
    if (role === 'owner' || role === 'admin') {
      await audit('blocked_create_privileged', null, username, { role })
      return json(origin, 403, { error: 'Owner is one fixed account and cannot be created; admins are granted by the owner only' })
    }
    if (!ROLES.has(role)) return json(origin, 400, { error: 'Role must be learner, parent or teacher' })
    // Optional extra held self roles; anything else is rejected, not
    // silently dropped, so admin mistakes surface.
    const rawAdditional = body.additional_roles ?? body.roles ?? []
    if (!Array.isArray(rawAdditional) || rawAdditional.length > 2
        || rawAdditional.some(r => typeof r !== 'string' || !ROLES.has(r)))
      return json(origin, 400, { error: 'additional_roles must be learner, parent or teacher (max 2 extra)' })
    const additionalRoles = [...new Set(rawAdditional as string[])].filter(r => r !== role)
    const { data: existing } = await admin.from('profiles').select('id').ilike('username', username).maybeSingle()
    if (existing) return json(origin, 409, { error: 'That username is already taken' })
    const password = tempPassword()
    const email = `${username}@accounts.abqi.org.et`
    const { data: created, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { name, role, roles: [role, ...additionalRoles], username, must_change_password: true },
    })
    if (error || !created.user) {
      const taken = /already|exists|registered/i.test(error?.message ?? '')
      return json(origin, taken ? 409 : 400, { error: taken ? 'That username is already taken' : 'Could not create account' })
    }
    const id = created.user.id
    const { error: pErr } = await admin.from('profiles').upsert({
      id, email, name, role, additional_roles: additionalRoles, phone, username, must_change_password: true, is_disabled: false,
    })
    if (pErr) { await admin.auth.admin.deleteUser(id); return json(origin, 500, { error: 'Could not create profile' }) }
    if (role === 'teacher' || additionalRoles.includes('teacher')) {
      // Unverified listing row so the teacher exists in admin/directory
      // workflow; public directory shows verified teachers only.
      await admin.from('teachers').upsert({ id, user_id: id, name, verified: false }, { onConflict: 'user_id' })
    }
    await audit('create_account', id, username, { role, additional_roles: additionalRoles })
    return json(origin, 201, { id, username, name, role, roles: [role, ...additionalRoles], temporary_password: password })
  }

  if (['reset_password','disable','enable'].includes(action)) {
    const targetId = String(body.user_id ?? '')
    if (!/^[0-9a-f-]{36}$/i.test(targetId)) return json(origin, 400, { error: 'Invalid user' })
    const { data: target } = await admin.from('profiles').select('id,username,role').eq('id', targetId).maybeSingle()
    if (!target) return json(origin, 404, { error: 'User not found' })
    if (target.role === 'owner') {
      await audit('blocked_owner_' + action, targetId, target.username)
      return json(origin, 403, { error: 'The owner account cannot be reset, disabled or changed' })
    }
    if (targetId === caller.id) return json(origin, 400, { error: 'You cannot do this to your own account' })
    if (action === 'reset_password') {
      const password = tempPassword()
      const { error } = await admin.auth.admin.updateUserById(targetId, { password })
      if (error) return json(origin, 400, { error: 'Could not reset password' })
      await admin.from('profiles').update({ must_change_password: true }).eq('id', targetId)
      await audit('reset_password', targetId, target.username)
      return json(origin, 200, { id: targetId, username: target.username, temporary_password: password })
    }
    const disable = action === 'disable'
    const { error } = await admin.auth.admin.updateUserById(targetId, { ban_duration: disable ? '876000h' : 'none' })
    if (error) return json(origin, 400, { error: 'Could not update account' })
    await admin.from('profiles').update({ is_disabled: disable }).eq('id', targetId)
    await audit(action, targetId, target.username)
    return json(origin, 200, { id: targetId, username: target.username, is_disabled: disable })
  }
  return json(origin, 400, { error: 'Unknown action' })
})
