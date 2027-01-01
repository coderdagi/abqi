/**
 * Telegram-only auth — Supabase Edge Function `telegram-auth`.
 *
 * Flow (no email, no code, no password anywhere):
 *   1. Browser runs the official Telegram Login Widget; Telegram returns a
 *      signed payload { id, first_name, ..., auth_date, hash }.
 *   2. This function verifies the HMAC with TELEGRAM_BOT_TOKEN (Edge secret,
 *      never in the frontend), checks auth_date freshness, then finds or
 *      creates the Supabase user for that Telegram id.
 *   3. It returns ONLY a one-time `token_hash` from
 *      admin.generateLink({ type: 'magiclink' }). generateLink does not send
 *      any email. The browser exchanges it via
 *      supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }), which
 *      creates a real Supabase session (refresh rotation, RLS, revocation).
 *
 * Why not mint a custom JWT here? A hand-rolled token would bypass Supabase
 * Auth session lifecycle (refresh, revocation, auth.uid() consistency) and
 * put long-lived signing material in this function. The magiclink token_hash
 * is single-use, short-lived, and issued by Supabase itself.
 *
 * Internal email: tg<telegram_id>@telegram.abqi.org.et — a deterministic
 * identifier for Supabase Auth only. It is not a mailbox, is never shown as
 * a contact email, and no mail is ever sent to it.
 *
 * Account linking (Google alongside Telegram): with { link: true } and a
 * valid signed-in session (Authorization header), this Telegram id is
 * attached to THAT account (e.g. a Google account) instead of creating
 * or switching to a separate one. If the Telegram id already belongs to
 * a different account, linking is refused (409) — accounts are never
 * silently merged, and the single owner account is never duplicated.
 * The profile's real email/name/avatar (from Google) are preserved.
 *
 * Deploy: supabase functions deploy telegram-auth --no-verify-jwt
 *         (verify_jwt = false is also set in supabase/config.toml; the
 *         Telegram HMAC is the credential, checked below before any admin
 *         call.) Secret: supabase secrets set TELEGRAM_BOT_TOKEN=...
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { verifyTelegramAuth, type TelegramAuthPayload } from './verify.ts'
import { verifyTelegramIdToken } from './verify-oidc.ts'
import { verifyMiniAppInitData } from './verify-miniapp.ts'

const ALLOWED_ORIGINS = new Set([
  'https://abqi.org.et',
  'https://www.abqi.org.et',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

const ROLES = new Set(['learner', 'parent', 'teacher'])

/**
 * Requested self roles from `role` + `roles[]` (multi-role): deduped,
 * self roles only (learner/parent/teacher -- admin/owner sent by a
 * client are dropped, never granted), max 3. `role` (the active-role
 * choice) comes first when valid, then roles[] in order.
 */
function parseRequestedRoles(body: Record<string, unknown>): string[] {
  const out: string[] = []
  const push = (v: unknown) => {
    if (typeof v === 'string' && ROLES.has(v) && !out.includes(v) && out.length < 3)
      out.push(v)
  }
  push(body.role)
  if (Array.isArray(body.roles)) for (const v of body.roles.slice(0, 3)) push(v)
  return out
}
const MAX_BODY_BYTES = 8192

// Best-effort per-isolate rate limit (Edge isolates are ephemeral; this
// blunts bursts, it is not a distributed limiter). 10 attempts / minute / IP.
const RATE_LIMIT = 10
const RATE_WINDOW_MS = 60_000
const attempts = new Map<string, number[]>()

function rateLimited(key: string): boolean {
  const now = Date.now()
  const recent = (attempts.get(key) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  )
  recent.push(now)
  attempts.set(key, recent)
  if (attempts.size > 5000) attempts.clear()
  return recent.length > RATE_LIMIT
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin':
      origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://abqi.org.et',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  }
}

function json(
  origin: string | null,
  status: number,
  body: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function optionalString(
  v: unknown,
  max: number
): string | undefined | null {
  if (v === undefined) return undefined
  if (typeof v !== 'string' || v.length > max) return null
  return v
}

/** Strict payload validation; unknown fields are dropped, never forwarded. */
function parsePayload(
  body: Record<string, unknown>
): { payload: TelegramAuthPayload; role: string | null; roles: string[] } | null {
  const { id, first_name, auth_date, hash } = body
  const last_name = optionalString(body.last_name, 128)
  const username = optionalString(body.username, 64)
  const photo_url = optionalString(body.photo_url, 512)
  if (
    typeof id !== 'number' ||
    typeof first_name !== 'string' ||
    first_name.length === 0 ||
    first_name.length > 128 ||
    typeof auth_date !== 'number' ||
    typeof hash !== 'string' ||
    last_name === null ||
    username === null ||
    photo_url === null ||
    (photo_url !== undefined && !photo_url.startsWith('https://'))
  ) {
    return null
  }
  // Role(s) are required for brand-new profiles (Teacher / Student /
  // Parent, multi-select allowed). For existing profiles the requested
  // self roles are ADDED to additional_roles below -- an existing
  // learner choosing Teacher gains teacher. Missing/invalid stays empty
  // here and is rejected below only if the profile turns out to be new
  // -- never a silent default.
  const roles = parseRequestedRoles(body)
  const safeRole = roles[0] ?? null
  return {
    payload: {
      id,
      first_name,
      ...(last_name !== undefined ? { last_name } : {}),
      ...(username !== undefined ? { username } : {}),
      ...(photo_url !== undefined ? { photo_url } : {}),
      auth_date,
      hash,
    },
    role: safeRole,
    roles,
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }
  if (req.method !== 'POST') {
    return json(origin, 405, { error: 'Method not allowed.' })
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json(origin, 403, { error: 'Origin not allowed.' })
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (rateLimited(ip)) {
    return json(origin, 429, { error: 'Too many attempts. Try again soon.' })
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const clientId = Deno.env.get('TELEGRAM_CLIENT_ID')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey || (!botToken && !clientId)) {
    return json(origin, 503, {
      error: 'Telegram login is not configured yet.',
    })
  }

  const raw = await req.text()
  if (raw.length > MAX_BODY_BYTES) {
    return json(origin, 413, { error: 'Payload too large.' })
  }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json(origin, 400, { error: 'Invalid request.' })
  }
  if (!isRecord(body)) {
    return json(origin, 400, { error: 'Invalid request.' })
  }
  // Preferred: official OIDC id_token, verified against Telegram's public
  // JWKS — no bot-token secret. Legacy widget HMAC kept as fallback.
  let payload: TelegramAuthPayload
  let role: string | null
  let requestedRoles: string[] = []
  if (typeof body.init_data === 'string') {
    // Telegram Mini App: initData HMAC needs the bot token secret.
    if (!botToken) {
      return json(origin, 503, {
        error: 'Telegram Mini App sign-in is not configured yet. Add TELEGRAM_BOT_TOKEN in Supabase secrets.',
        code: 'token_not_configured',
      })
    }
    requestedRoles = parseRequestedRoles(body)
    role = requestedRoles[0] ?? null
    const verified = await verifyMiniAppInitData(body.init_data, botToken).catch(
      () => ({ ok: false as const, reason: 'invalid' as const })
    )
    if (!verified.ok) {
      return json(origin, 401, {
        error: verified.reason === 'stale'
          ? 'Telegram sign-in expired. Close and reopen Abqi in Telegram.'
          : 'Telegram sign-in could not be verified.',
      })
    }
    payload = verified.user
  } else   if (typeof body.id_token === 'string') {
    if (!clientId) {
      return json(origin, 503, { error: 'Telegram login is not configured yet.' })
    }
    requestedRoles = parseRequestedRoles(body)
    role = requestedRoles[0] ?? null
    const verified = await verifyTelegramIdToken(body.id_token, clientId).catch(
      () => ({ ok: false as const, reason: 'invalid' as const })
    )
    if (!verified.ok) {
      return json(origin, 401, {
        error: verified.reason === 'stale'
          ? 'Telegram sign-in expired. Please try again.'
          : 'Telegram sign-in could not be verified.',
      })
    }
    payload = { ...verified.user, auth_date: Math.floor(Date.now() / 1000), hash: '' }
  } else {
    if (!botToken) {
      return json(origin, 503, { error: 'Telegram login is not configured yet.' })
    }
    const parsed = parsePayload(body)
    if (!parsed) return json(origin, 400, { error: 'Invalid Telegram payload.' })
    payload = parsed.payload; role = parsed.role; requestedRoles = parsed.roles
    const verified = await verifyTelegramAuth(payload, botToken)
    if (!verified.ok) {
      return json(origin, 401, {
        error: verified.reason === 'stale'
          ? 'Telegram sign-in expired. Please try again.'
          : 'Telegram sign-in could not be verified.',
      })
    }
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Explicit link intent (Settings "Link Telegram", or Mini App sign-in
  // with an existing Google/manual session). The anon key alone is not
  // a session: getUser() only succeeds for a real user JWT.
  const linkIntent = body.link === true
  let callerId: string | null = null
  if (linkIntent) {
    const authHeader = req.headers.get('authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (token) {
      const { data: caller } = await admin.auth.getUser(token)
      callerId = caller?.user?.id ?? null
    }
  }

  const telegramId = payload.id
  const internalEmail = `tg${telegramId}@telegram.abqi.org.et`
  const displayName = [payload.first_name, payload.last_name]
    .filter(Boolean)
    .join(' ')
    .trim()

  // 1) Existing profile linked to this Telegram id?
  let userId: string | null = null
  let isNewUser = false
  const { data: linkedProfile } = await admin
    .from('profiles')
    .select('id, is_disabled, role, additional_roles')
    .eq('telegram_id', telegramId)
    .maybeSingle()
  if (linkedProfile?.id && linkedProfile.is_disabled) {
    return json(origin, 403, { error: 'This account is disabled. Call 0995270894.' })
  }
  if (linkedProfile?.id) userId = linkedProfile.id as string

  if (linkIntent && callerId) {
    if (userId && userId !== callerId) {
      return json(origin, 409, {
        error:
          'This Telegram account is already linked to a different Abqi account. Sign out and sign in with Telegram to use that account, or call 0995270894.',
        code: 'telegram_already_linked',
      })
    }
    // Attach to the signed-in account (Google/manual/owner): no new
    // account, no role choice needed, roles stay as they are.
    userId = callerId
  }

  // New users must choose Teacher or Student (Parent also accepted,
  // multi-select via roles[]) before any account is created. Existing
  // linked profiles keep their active role; requested self roles they
  // do not hold yet are added to additional_roles in step 3.
  if (!userId && !role) {
    return json(origin, 422, {
      error: 'Choose Teacher or Student to create your account.',
      code: 'role_required',
    })
  }

  // 2) Otherwise create the auth user. email_confirm: the Telegram HMAC is
  //    the proof of identity; there is no mailbox to confirm.
  if (!userId) {
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: internalEmail,
        email_confirm: true,
        user_metadata: {
          name: displayName,
          role: role ?? undefined,
          roles: requestedRoles,
          telegram_id: telegramId,
          telegram_username: payload.username ?? null,
          avatar_url: payload.photo_url ?? null,
        },
        app_metadata: { provider: 'telegram', providers: ['telegram'] },
      })
    if (created?.user) {
      userId = created.user.id
      isNewUser = true
    } else {
      // Probably already exists (profile row missing telegram_id, e.g.
      // created before this migration). Find by deterministic email.
      if (createError) {
        for (let page = 1; page <= 20 && !userId; page++) {
          const { data: list, error: listError } =
            await admin.auth.admin.listUsers({ page, perPage: 1000 })
          if (listError || !list?.users?.length) break
          const match = list.users.find((u) => u.email === internalEmail)
          if (match) userId = match.id
          if (list.users.length < 1000) break
        }
      }
      if (!userId) {
        return json(origin, 500, {
          error: 'Could not sign you in. Please try again.',
        })
      }
    }
  }

  // 3) Upsert the profile link. Existing users: refresh Telegram display
  //    fields and ADD any requested self roles they do not hold yet to
  //    additional_roles (active role never overwritten; the owner
  //    gains nothing -- owner is primary-only -- and 'admin' is
  //    granted by the owner only, never here). New users: primary =
  //    role (or first of roles[]), additional_roles = the rest.
  const { data: existingProfile } = await admin
    .from('profiles')
    .select(
      'id, role, additional_roles, teacher_slug, email, name, avatar_url, role_choice_pending'
    )
    .eq('id', userId)
    .maybeSingle()
  const internalEmailPattern =
    /^(tg\d+@telegram|[^@]+@accounts)\.abqi\.org\.et$/i
  const profileFields: Record<string, unknown> = {
    id: userId,
    telegram_id: telegramId,
    telegram_username: payload.username ?? null,
  }
  // Never overwrite a real (Google) email/name/avatar with Telegram
  // placeholders; fill them only when missing/internal.
  if (
    !existingProfile?.email ||
    internalEmailPattern.test(existingProfile.email as string)
  ) {
    profileFields.email = internalEmail
  }
  if (!existingProfile?.name) profileFields.name = displayName
  if (!existingProfile?.avatar_url && payload.photo_url) {
    profileFields.avatar_url = payload.photo_url
  }
  const heldRoles = (row: { role?: unknown; additional_roles?: unknown } | null) =>
    row?.role
      ? [row.role as string,
         ...(Array.isArray(row.additional_roles) ? row.additional_roles as string[] : [])]
      : []
  if (!existingProfile?.id && role) {
    profileFields.role = role
    profileFields.additional_roles = requestedRoles.filter((r) => r !== role)
    isNewUser = true
  } else if (existingProfile?.id && requestedRoles.length > 0
      && existingProfile.role_choice_pending) {
    // Google account still choosing roles, now linking Telegram with
    // roles chosen: apply them as the account's roles.
    profileFields.role = requestedRoles[0]
    profileFields.additional_roles = requestedRoles.slice(1)
    profileFields.role_choice_pending = false
  } else if (existingProfile?.id && requestedRoles.length > 0
      && existingProfile.role !== 'owner') {
    const held = heldRoles(existingProfile)
    const toAdd = requestedRoles.filter((r) => !held.includes(r))
    if (toAdd.length > 0) {
      profileFields.additional_roles = [
        ...(Array.isArray(existingProfile.additional_roles)
          ? existingProfile.additional_roles as string[] : []),
        ...toAdd,
      ]
    }
  }
  const { data: disabledCheck } = await admin
    .from('profiles').select('is_disabled').eq('id', userId).maybeSingle()
  if (disabledCheck?.is_disabled) {
    return json(origin, 403, { error: 'This account is disabled. Call 0995270894.' })
  }
  const { error: profileError } = await admin
    .from('profiles')
    .upsert(profileFields, { onConflict: 'id' })
  if (profileError) {
    return json(origin, 500, {
      error: 'Could not sign you in. Please try again.',
    })
  }

  // Teacher held (new or just gained): make sure the unverified
  // directory row + slug exist, same as add_my_role does in the DB.
  const heldAfter = heldRoles({
    role: (profileFields.role as string) ?? existingProfile?.role,
    additional_roles:
      (profileFields.additional_roles as string[] | undefined)
      ?? existingProfile?.additional_roles,
  })
  if (heldAfter.includes('teacher')) {
    await admin.from('teachers').upsert(
      { id: userId, user_id: userId, name: displayName, verified: false },
      { onConflict: 'user_id', ignoreDuplicates: true }
    )
    if (!existingProfile?.teacher_slug) {
      await admin.from('profiles')
        .update({ teacher_slug: userId.replace(/-/g, '').slice(0, 10) })
        .eq('id', userId).is('teacher_slug', null)
    }
  }

  // 4) One-time session token. No email is sent by generateLink.
  // Use the account's real auth email (a linked Google account keeps
  // its Gmail address; Telegram-only accounts use the internal one).
  const { data: authUser } = await admin.auth.admin.getUserById(userId)
  const { data: link, error: linkError } =
    await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: authUser?.user?.email ?? internalEmail,
    })
  const tokenHash = link?.properties?.hashed_token
  if (linkError || !tokenHash) {
    return json(origin, 500, {
      error: 'Could not sign you in. Please try again.',
    })
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('name, role, additional_roles')
    .eq('id', userId)
    .maybeSingle()

  // Group gate: verify @abqiet membership server-side (getChatMember)
  // and cache it. Sign-in itself is never blocked — the app shows a
  // join prompt + Recheck, and booking/ad creation is blocked in the
  // DB for verified non-members. Staff bypass. No token = unknown.
  let groupMember: boolean | null = null
  const effectiveRole = (profile?.role as string) || role || 'learner'
  const userRoles = heldRoles(profile).length > 0
    ? heldRoles(profile) : [effectiveRole]
  // Staff bypass includes held admin (additional_roles), not only primary.
  if (['admin', 'owner'].includes(effectiveRole) || userRoles.includes('admin')) {
    groupMember = true
  } else if (botToken) {
    try {
      const { data: gs } = await admin
        .from('telegram_group_settings')
        .select('group_username,group_chat_id,gate_enabled')
        .eq('id', 1)
        .maybeSingle()
      if (gs && gs.gate_enabled === false) {
        groupMember = true
      } else {
        const chatRef =
          (gs?.group_chat_id as number | null) ??
          `@${(gs?.group_username as string) || 'abqiet'}`
        const res = await fetch(
          `https://api.telegram.org/bot${botToken}/getChatMember`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatRef, user_id: telegramId }),
          }
        )
        const data = await res.json().catch(() => null)
        if (data?.ok) {
          const st = String(data.result?.status ?? '')
          groupMember =
            ['creator', 'administrator', 'member'].includes(st) ||
            (st === 'restricted' && data.result?.is_member === true)
          await admin
            .from('profiles')
            .update({
              telegram_group_member: groupMember,
              telegram_group_checked_at: new Date().toISOString(),
            })
            .eq('id', userId)
        }
      }
    } catch {
      groupMember = null // unknown: prompt in app, never lock out here
    }
  }

  return json(origin, 200, {
    token_hash: tokenHash,
    is_new_user: isNewUser,
    linked: Boolean(linkIntent && callerId && callerId === userId),
    group_member: groupMember,
    group_url: 'https://t.me/abqiet',
    user: {
      name: (profile?.name as string) || displayName,
      role: effectiveRole,
      roles: userRoles,
    },
  })
})
