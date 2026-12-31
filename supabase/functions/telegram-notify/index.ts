/**
 * telegram-notify — sends queued Abqi notifications as Telegram DMs and
 * powers the admin Telegram status/test page.
 *
 * Secrets (Edge Function secrets, never in repo/chat):
 *   TELEGRAM_BOT_TOKEN      bot token from BotFather (owner adds it)
 *   TELEGRAM_NOTIFY_SECRET  shared secret for pg_cron dispatch calls
 *   TELEGRAM_WEBHOOK_SECRET secret_token for the bot webhook
 *
 * Actions (POST JSON):
 *   process   drain telegram_notification_queue (cron secret OR staff JWT)
 *   status    staff only: token configured? bot username, webhook, queue
 *             counts + recent log. Never returns the token.
 *   test      staff only: send a test DM to the caller
 *   setup_bot staff/cron only: setWebhook + chat menu button beside the
 *             text input (web_app "Open Abqi") + commands; the persistent
 *             bottom reply keyboard is sent by the webhook on /start,/menu
 *
 * If TELEGRAM_BOT_TOKEN is missing/invalid, rows stay pending with a clear
 * last_error and in-app notifications keep working. Nothing is faked sent.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SITE = 'https://abqi.org.et'

const BOT_USERNAME = 'Abqibot'
/** All Abqi links from Telegram open the Mini App on @Abqibot.
 * Group chats cannot use web_app buttons, so group buttons use
 * https://t.me/Abqibot?startapp=<slug>; the app routes start_param.
 * Requires BotFather Configure Mini App URL = https://abqi.org.et
 * (owner step, see docs/telegram-push.md). Private chats keep web_app
 * buttons, which open the same Mini App directly at the exact page. */
const STARTAPP_SLUGS: Record<string, string> = {
  '/': 'home',
  '/teachers': 'teachers',
  '/ads': 'ads',
  '/bookings': 'bookings',
  '/my-lessons': 'lessons',
  '/lessons': 'lessons',
  '/help-center': 'help',
  '/dashboard': 'dashboard',
  '/payments': 'payments',
  '/admin/payments': 'admin_payments',
  '/admin': 'admin',
  '/admin/telegram': 'admin_telegram',
  '/notifications': 'notifications',
  '/reviews': 'reviews',
  '/in-person': 'in_person',
  '/sign-in': 'sign_in',
  '/teacher-verification': 'verification',
  '/settings/notifications': 'settings_notifications',
}
export function startAppParam(path: string): string {
  const clean = path.startsWith('/') ? path : '/' + path
  if (STARTAPP_SLUGS[clean]) return STARTAPP_SLUGS[clean]
  // Detail paths (e.g. /ad/<uuid>, /video-class/<uuid>): base64url,
  // only [A-Za-z0-9_-] as Telegram startapp requires. App decodes p-*.
  const b64 = btoa(clean).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return 'p-' + b64
}
export function miniAppLink(path: string): string {
  return `https://t.me/${BOT_USERNAME}?startapp=${startAppParam(path)}`
}
const ALLOWED_ORIGINS = new Set([
  SITE,
  'https://www.abqi.org.et',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

function cors(origin: string | null) {
  return {
    'Access-Control-Allow-Origin':
      origin && ALLOWED_ORIGINS.has(origin) ? origin : SITE,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}
function json(origin: string | null, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  })
}
function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

type Admin = ReturnType<typeof createClient>

async function tg(token: string, method: string, payload: unknown) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    })
    const data = await res.json().catch(() => ({}))
    return { status: res.status, data }
  } catch {
    // Network/timeout: caller treats as not-ok and retries later;
    // never let one Telegram call 500 the whole setup/queue run.
    return { status: 0, data: {} as Record<string, unknown> }
  }
}

async function callerProfile(req: Request, admin: Admin) {
  const auth = req.headers.get('authorization') ?? ''
  const jwt = auth.replace(/^Bearer\s+/i, '')
  if (!jwt) return null
  const { data, error } = await admin.auth.getUser(jwt)
  if (error || !data.user) return null
  const { data: profile } = await admin
    .from('profiles')
    .select('id, name, role, telegram_id, telegram_group_member')
    .eq('id', data.user.id)
    .maybeSingle()
  return profile ?? null
}

async function callerStaff(req: Request, admin: Admin) {
  const profile = await callerProfile(req, admin)
  if (!profile || !['admin', 'owner'].includes(profile.role as string)) {
    return null
  }
  return profile
}

// ---- Telegram group @abqiet -------------------------------------------
interface GroupSettings {
  group_username: string
  group_chat_id: number | null
  gate_enabled: boolean
  announce_ads: boolean
  welcome_enabled: boolean
  promo_enabled: boolean
}

async function groupSettings(admin: Admin): Promise<GroupSettings> {
  const { data } = await admin
    .from('telegram_group_settings')
    .select(
      'group_username,group_chat_id,gate_enabled,announce_ads,welcome_enabled,promo_enabled'
    )
    .eq('id', 1)
    .maybeSingle()
  return (
    (data as GroupSettings | null) ?? {
      group_username:
        Deno.env.get('TELEGRAM_GROUP_USERNAME')?.replace(/^@/, '') || 'abqiet',
      group_chat_id: null,
      gate_enabled: true,
      announce_ads: true,
      welcome_enabled: true,
      promo_enabled: true,
    }
  )
}

function groupChatRef(s: GroupSettings): string | number {
  return s.group_chat_id ?? `@${s.group_username}`
}

const MEMBER_STATUSES = new Set(['creator', 'administrator', 'member'])

/** getChatMember + cache on profile. Returns member true/false/null(unknown). */
async function checkGroupMembership(
  admin: Admin,
  token: string | undefined,
  profile: { id: string; telegram_id: number | null; role: string }
): Promise<{ member: boolean | null; reason: string; group: string }> {
  const s = await groupSettings(admin)
  const group = `@${s.group_username}`
  if (['admin', 'owner'].includes(profile.role)) {
    return { member: true, reason: 'staff_bypass', group }
  }
  if (!s.gate_enabled) return { member: true, reason: 'gate_off', group }
  if (!profile.telegram_id) {
    return { member: null, reason: 'no_telegram_id', group }
  }
  if (!token) return { member: null, reason: 'token_not_configured', group }
  const { status, data } = await tg(token, 'getChatMember', {
    chat_id: groupChatRef(s),
    user_id: profile.telegram_id,
  })
  if (!data?.ok) {
    return {
      member: null,
      reason:
        status === 401 || status === 404 ? 'invalid_token' : `telegram_${status}`,
      group,
    }
  }
  const st = String(data.result?.status ?? '')
  const member =
    MEMBER_STATUSES.has(st) ||
    (st === 'restricted' && data.result?.is_member === true)
  await admin
    .from('profiles')
    .update({
      telegram_group_member: member,
      telegram_group_checked_at: new Date().toISOString(),
    })
    .eq('id', profile.id)
  return { member, reason: member ? 'member' : 'not_member', group }
}

async function processGroupPosts(admin: Admin, token: string | undefined) {
  const { data: due } = await admin
    .from('telegram_group_posts')
    .select('id,kind,text,link_path,pin,attempts,photo_url,photo_data')
    .eq('status', 'pending')
    .lte('next_attempt_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(20)
  const rows = (due ?? []) as Array<Record<string, unknown>>
  if (!token) {
    for (const row of rows) {
      await admin
        .from('telegram_group_posts')
        .update({
          last_error: 'token_not_configured',
          next_attempt_at: new Date(Date.now() + 3600_000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id as string)
    }
    return { groupDue: rows.length, groupSent: 0 }
  }
  const s = await groupSettings(admin)
  let groupSent = 0
  for (const row of rows) {
    const { data: claimed } = await admin
      .from('telegram_group_posts')
      .update({ status: 'sending', updated_at: new Date().toISOString() })
      .eq('id', row.id as string)
      .eq('status', 'pending')
      .select('id')
    if (!claimed?.length) continue
    const path =
      typeof row.link_path === 'string' && row.link_path.startsWith('/')
        ? row.link_path
        : '/ads'
    const replyMarkup =
      row.kind === 'teacher_verification_announcement'
        ? {
            inline_keyboard: [
              [
                { text: 'Register as Teacher', url: miniAppLink('/sign-in') },
                {
                  text: 'Verify documents',
                  url: miniAppLink('/teacher-verification'),
                },
              ],
              [
                { text: 'Course ads', url: miniAppLink('/ads') },
                { text: 'Teachers', url: miniAppLink('/teachers') },
              ],
            ],
          }
        : {
            inline_keyboard: [
              [
                { text: 'Open Abqi', url: miniAppLink(path) },
                { text: 'Course ads', url: miniAppLink('/ads') },
                { text: 'Teachers', url: miniAppLink('/teachers') },
              ],
              [
                { text: 'Join group', url: `https://t.me/${s.group_username}` },
                { text: 'Open Mini App', url: miniAppLink('/') },
              ],
            ],
          }
    let status: number
    let data: Record<string, unknown>
    const photoData =
      typeof row.photo_data === 'string' && row.photo_data ? row.photo_data : null
    const photoUrl =
      typeof row.photo_url === 'string' && row.photo_url.startsWith('https://')
        ? row.photo_url
        : null
    if (photoData) {
      // Direct multipart upload (no public URL needed).
      const bytes = Uint8Array.from(atob(photoData), (c) => c.charCodeAt(0))
      const form = new FormData()
      form.append('chat_id', String(groupChatRef(s)))
      form.append(
        'photo',
        new Blob([bytes], { type: 'image/jpeg' }),
        'abqi-announcement.jpg'
      )
      form.append('caption', escapeHtml(String(row.text)).slice(0, 1024))
      form.append('parse_mode', 'HTML')
      form.append('reply_markup', JSON.stringify(replyMarkup))
      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
      })
      status = res.status
      data = await res.json().catch(() => ({}))
    } else if (photoUrl) {
      ;({ status, data } = await tg(token, 'sendPhoto', {
        chat_id: groupChatRef(s),
        photo: photoUrl,
        caption: escapeHtml(String(row.text)).slice(0, 1024),
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }))
    } else {
      ;({ status, data } = await tg(token, 'sendMessage', {
        chat_id: groupChatRef(s),
        text: escapeHtml(String(row.text)),
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }))
    }
    const finish = (patch: Record<string, unknown>) =>
      admin
        .from('telegram_group_posts')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', row.id as string)
    if (data?.ok) {
      groupSent++
      const messageId = data.result?.message_id ?? null
      if (row.pin && messageId) {
        await tg(token, 'pinChatMessage', {
          chat_id: groupChatRef(s),
          message_id: messageId,
          disable_notification: true,
        })
      }
      await finish({
        status: 'sent',
        last_error: null,
        telegram_message_id: messageId,
        sent_at: new Date().toISOString(),
        photo_data: null,
      })
    } else if (status === 401 || status === 404) {
      await finish({
        status: 'pending',
        last_error: 'invalid_token',
        next_attempt_at: new Date(Date.now() + 3600_000).toISOString(),
      })
      break
    } else {
      const attempts = Number(row.attempts ?? 0) + 1
      const retryAfter =
        Number(data?.parameters?.retry_after) ||
        Math.min(2 ** attempts, 60) * 60
      await finish({
        status: attempts >= 5 ? 'failed' : 'pending',
        attempts,
        last_error: `telegram_${status}: ${String(data?.description ?? '').slice(0, 120)}`,
        next_attempt_at: new Date(Date.now() + retryAfter * 1000).toISOString(),
      })
    }
  }
  return { groupDue: rows.length, groupSent }
}

interface QueueRow {
  id: string
  user_id: string
  event_type: string
  title_en: string
  body_en: string
  title_am: string | null
  body_am: string | null
  link_path: string | null
  attempts: number
}

async function processQueue(admin: Admin, token: string | undefined) {
  // Recover rows stuck in 'sending' from a crashed run.
  await admin
    .from('telegram_notification_queue')
    .update({ status: 'pending', updated_at: new Date().toISOString() })
    .eq('status', 'sending')
    .lt('updated_at', new Date(Date.now() - 10 * 60_000).toISOString())

  const { data: due } = await admin
    .from('telegram_notification_queue')
    .select(
      'id,user_id,event_type,title_en,body_en,title_am,body_am,link_path,attempts'
    )
    .eq('status', 'pending')
    .lte('next_attempt_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(50)
  const rows = (due ?? []) as QueueRow[]

  if (!token) {
    // Graceful: keep pending, retry in an hour, say why. In-app already sent.
    for (const row of rows) {
      await admin
        .from('telegram_notification_queue')
        .update({
          last_error: 'token_not_configured',
          next_attempt_at: new Date(Date.now() + 3600_000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id)
    }
    return { configured: false, due: rows.length, sent: 0 }
  }

  let sent = 0
  let failed = 0
  let blocked = 0
  for (const row of rows) {
    // Claim atomically so overlapping runs cannot double-send.
    const { data: claimed } = await admin
      .from('telegram_notification_queue')
      .update({ status: 'sending', updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('status', 'pending')
      .select('id')
    if (!claimed?.length) continue

    const { data: profile } = await admin
      .from('profiles')
      .select('telegram_id, preferred_locale, telegram_notifications, is_disabled')
      .eq('id', row.user_id)
      .maybeSingle()

    const finish = (patch: Record<string, unknown>) =>
      admin
        .from('telegram_notification_queue')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', row.id)

    if (!profile?.telegram_id) {
      await finish({ status: 'skipped', last_error: 'no_telegram_id' })
      continue
    }
    if (profile.telegram_notifications === false || profile.is_disabled) {
      await finish({ status: 'skipped', last_error: 'opted_out_or_disabled' })
      continue
    }

    const am = profile.preferred_locale === 'am' && row.title_am
    const title = am ? (row.title_am as string) : row.title_en
    const body = am ? (row.body_am ?? row.body_en) : row.body_en
    const path =
      row.link_path && row.link_path.startsWith('/') ? row.link_path : '/notifications'
    const url = SITE + path
    const text = `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`

    const { status, data } = await tg(token, 'sendMessage', {
      chat_id: profile.telegram_id,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: am ? 'በአብቂ ክፈት' : 'Open in Abqi', web_app: { url } },
          ],
        ],
      },
    })

    if (data?.ok) {
      sent++
      await finish({
        status: 'sent',
        last_error: null,
        telegram_message_id: data.result?.message_id ?? null,
        sent_at: new Date().toISOString(),
      })
    } else if (status === 401 || status === 404) {
      // Invalid/revoked token: do not burn attempts, retry in an hour.
      await finish({
        status: 'pending',
        last_error: 'invalid_token',
        next_attempt_at: new Date(Date.now() + 3600_000).toISOString(),
      })
      return { configured: true, tokenValid: false, due: rows.length, sent, failed, blocked }
    } else if (status === 403) {
      blocked++
      await finish({
        status: 'blocked',
        last_error: 'bot_blocked_or_not_started',
      })
    } else {
      const attempts = row.attempts + 1
      const retryAfter =
        Number(data?.parameters?.retry_after) ||
        Math.min(2 ** attempts, 60) * 60
      failed++
      await finish({
        status: attempts >= 5 ? 'failed' : 'pending',
        attempts,
        last_error: `telegram_${status}`,
        next_attempt_at: new Date(Date.now() + retryAfter * 1000).toISOString(),
      })
    }
  }
  return { configured: true, tokenValid: true, due: rows.length, sent, failed, blocked }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors(origin) })
  }
  if (req.method !== 'POST') return json(origin, 405, { error: 'Method not allowed.' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return json(origin, 503, { error: 'Not configured.' })
  }
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN') || undefined

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    return json(origin, 400, { error: 'Invalid request.' })
  }
  const action = typeof body.action === 'string' ? body.action : 'process'

  const cronSecret = Deno.env.get('TELEGRAM_NOTIFY_SECRET')
  const isCron =
    !!cronSecret &&
    req.headers.get('x-telegram-notify-secret') === cronSecret
  const staff = isCron ? null : await callerStaff(req, admin)

  if (action === 'process') {
    if (!isCron && !staff) return json(origin, 403, { error: 'Staff only.' })
    const dm = await processQueue(admin, token)
    const group = await processGroupPosts(admin, token)
    return json(origin, 200, { ...dm, ...group })
  }

  if (action === 'check_group_membership') {
    const profile = await callerProfile(req, admin)
    if (!profile) return json(origin, 403, { error: 'Sign in first.' })
    const s = await groupSettings(admin)
    const result = await checkGroupMembership(admin, token, {
      id: profile.id as string,
      telegram_id: (profile.telegram_id as number | null) ?? null,
      role: profile.role as string,
    })
    return json(origin, 200, {
      ...result,
      gateEnabled: s.gate_enabled,
      groupUrl: `https://t.me/${s.group_username}`,
      message:
        result.member === true
          ? 'You are in the Abqi group. Welcome!'
          : result.member === false
            ? `Join ${result.group} on Telegram, then tap Recheck.`
            : result.reason === 'no_telegram_id'
              ? `Join ${result.group} on Telegram. Your account has no Telegram linked, so we cannot verify automatically — sign in with Telegram to verify.`
              : 'Group check is not configured yet (bot token). Please join the group; nothing is blocked until it is.',
    })
  }

  if (!staff && !(isCron && action === 'setup_bot')) return json(origin, 403, { error: 'Staff only.' })

  if (action === 'status') {
    let bot: { username?: string; valid: boolean } | null = null
    let webhook: unknown = null
    let menuButton: unknown = null
    if (token) {
      const me = await tg(token, 'getMe', {})
      bot = { valid: !!me.data?.ok, username: me.data?.result?.username }
      if (me.data?.ok) {
        const wh = await tg(token, 'getWebhookInfo', {})
        webhook = {
          url: wh.data?.result?.url ?? '',
          pending: wh.data?.result?.pending_update_count ?? 0,
          lastError: wh.data?.result?.last_error_message ?? null,
        }
        const mb = await tg(token, 'getChatMenuButton', {})
        menuButton = mb.data?.ok
          ? {
              type: mb.data.result?.type ?? null,
              text: mb.data.result?.text ?? null,
              url: mb.data.result?.web_app?.url ?? null,
            }
          : null
      }
    }
    const counts: Record<string, number> = {}
    for (const s of ['pending', 'sending', 'sent', 'failed', 'blocked', 'skipped']) {
      const { count } = await admin
        .from('telegram_notification_queue')
        .select('id', { count: 'exact', head: true })
        .eq('status', s)
      counts[s] = count ?? 0
    }
    const { count: telegramUsers } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .not('telegram_id', 'is', null)
    const { data: recent } = await admin
      .from('telegram_notification_queue')
      .select('event_type,status,attempts,last_error,created_at,sent_at')
      .order('created_at', { ascending: false })
      .limit(20)
    const gs = await groupSettings(admin)
    let groupInfo: Record<string, unknown> = {
      username: gs.group_username,
      url: `https://t.me/${gs.group_username}`,
      chatId: gs.group_chat_id,
      gateEnabled: gs.gate_enabled,
      announceAds: gs.announce_ads,
      welcomeEnabled: gs.welcome_enabled,
      promoEnabled: gs.promo_enabled,
      reachable: null,
      memberCount: null,
      botIsAdmin: null,
    }
    if (token && bot?.valid) {
      const chat = await tg(token, 'getChat', { chat_id: groupChatRef(gs) })
      if (chat.data?.ok) {
        const chatId = chat.data.result?.id as number
        if (chatId && chatId !== gs.group_chat_id) {
          await admin
            .from('telegram_group_settings')
            .update({ group_chat_id: chatId, updated_at: new Date().toISOString() })
            .eq('id', 1)
        }
        const count = await tg(token, 'getChatMemberCount', {
          chat_id: groupChatRef(gs),
        })
        const me = await tg(token, 'getMe', {})
        let botIsAdmin: boolean | null = null
        if (me.data?.result?.id) {
          const mine = await tg(token, 'getChatMember', {
            chat_id: groupChatRef(gs),
            user_id: me.data.result.id,
          })
          botIsAdmin = mine.data?.ok
            ? ['administrator', 'creator'].includes(
                String(mine.data.result?.status ?? '')
              )
            : null
        }
        groupInfo = {
          ...groupInfo,
          chatId: chatId ?? gs.group_chat_id,
          title: chat.data.result?.title ?? null,
          reachable: true,
          memberCount: count.data?.ok ? count.data.result : null,
          botIsAdmin,
        }
      } else {
        groupInfo = { ...groupInfo, reachable: false }
      }
    }
    const groupCounts: Record<string, number> = {}
    for (const st of ['pending', 'sent', 'failed']) {
      const { count } = await admin
        .from('telegram_group_posts')
        .select('id', { count: 'exact', head: true })
        .eq('status', st)
      groupCounts[st] = count ?? 0
    }
    const { data: groupRecent } = await admin
      .from('telegram_group_posts')
      .select('kind,status,last_error,created_at,sent_at')
      .order('created_at', { ascending: false })
      .limit(10)
    return json(origin, 200, {
      tokenConfigured: !!token,
      bot,
      webhook,
      menuButton,
      counts,
      telegramUsers: telegramUsers ?? 0,
      recent: recent ?? [],
      group: { ...groupInfo, counts: groupCounts, recent: groupRecent ?? [] },
    })
  }

  if (action === 'test') {
    if (!token) {
      return json(origin, 200, {
        ok: false,
        reason: 'token_not_configured',
        message:
          'No TELEGRAM_BOT_TOKEN secret yet. Add a fresh token in Supabase Edge Functions secrets (never in chat), then test again.',
      })
    }
    if (!staff.telegram_id) {
      return json(origin, 200, {
        ok: false,
        reason: 'no_telegram_id',
        message: 'Your account has no Telegram id. Sign in with Telegram first.',
      })
    }
    const { status, data } = await tg(token, 'sendMessage', {
      chat_id: staff.telegram_id,
      text: '<b>Abqi test</b>\nTelegram notifications are working. / የቴሌግራም ማሳወቂያዎች እየሰሩ ነው።',
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: 'Open in Abqi', web_app: { url: SITE + '/dashboard' } },
          ],
        ],
      },
    })
    return json(origin, 200, {
      ok: !!data?.ok,
      reason: data?.ok
        ? 'sent'
        : status === 403
          ? 'bot_not_started'
          : status === 401 || status === 404
            ? 'invalid_token'
            : `telegram_${status}`,
      message: data?.ok
        ? 'Test message sent to your Telegram.'
        : status === 403
          ? 'Open @Abqibot in Telegram and tap Start first, then test again.'
          : 'Telegram refused the message. Check the token is fresh and correct.',
    })
  }

  if (
    action === 'group_test_post' ||
    action === 'group_promo' ||
    action === 'group_pin_welcome'
  ) {
    const gs = await groupSettings(admin)
    const texts: Record<string, { kind: string; text: string; pin: boolean }> = {
      group_test_post: {
        kind: 'test',
        pin: false,
        text: '✅ Abqi bot test — group announcements are working.\nNew teacher ads and verified teachers will be posted here.',
      },
      group_promo: {
        kind: 'promo',
        pin: false,
        text: '🎓 Abqi — find teachers, book lessons, pay with Telebirr or CBE.\nTeachers: post your course ad free. Students: choose Teacher or Student, join this group, and book.\nHelp: call 0995270894 · Bot: @Abqibot',
      },
      group_pin_welcome: {
        kind: 'welcome_pin',
        pin: true,
        text: '📌 Welcome to Abqi Platform!\n1) Tap Open Abqi below (Mini App in @Abqibot)\n2) Choose Teacher or Student\n3) Stay in this group — new course ads are posted here\nTeachers post ads free. Students book and pay with Telebirr or CBE; admin checks every payment by hand.\nHelp: call 0995270894',
      },
    }
    const item = texts[action]
    const { error } = await admin.from('telegram_group_posts').insert({
      kind: item.kind,
      text: item.text,
      link_path: '/ads',
      pin: item.pin,
    })
    if (error) return json(origin, 500, { ok: false, message: error.message })
    if (!token) {
      return json(origin, 200, {
        ok: false,
        reason: 'token_not_configured',
        message: `Queued for @${gs.group_username}. It will post automatically once TELEGRAM_BOT_TOKEN is added in Supabase secrets.`,
      })
    }
    const res = await processGroupPosts(admin, token)
    return json(origin, 200, {
      ok: res.groupSent > 0,
      message:
        res.groupSent > 0
          ? `Posted to @${gs.group_username}.`
          : `Could not post to @${gs.group_username} yet — check the bot is admin in the group and the token is fresh. It stays queued and retries.`,
    })
  }

  if (action === 'group_announcement') {
    const gs = await groupSettings(admin)
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    const photoUrl =
      typeof body.photo_url === 'string' && body.photo_url.startsWith('https://')
        ? body.photo_url
        : null
    if (!text || text.length > 1024) {
      return json(origin, 400, {
        ok: false,
        message: 'Announcement text is required (max 1024 characters with a photo).',
      })
    }
    const { error } = await admin.from('telegram_group_posts').insert({
      kind: 'announcement',
      text,
      link_path: '/',
      pin: body.pin === true,
      photo_url: photoUrl,
    })
    if (error) return json(origin, 500, { ok: false, message: error.message })
    if (!token) {
      return json(origin, 200, {
        ok: false,
        reason: 'token_not_configured',
        message: `Queued for @${gs.group_username}.`,
      })
    }
    const res = await processGroupPosts(admin, token)
    return json(origin, 200, {
      ok: res.groupSent > 0,
      message:
        res.groupSent > 0
          ? `Announcement posted to @${gs.group_username}.`
          : 'Announcement queued; it will retry automatically.',
    })
  }

  if (action === 'update_group_settings') {
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }
    for (const key of [
      'gate_enabled',
      'announce_ads',
      'welcome_enabled',
      'promo_enabled',
    ]) {
      if (typeof body[key] === 'boolean') patch[key] = body[key]
    }
    if (
      typeof body.group_username === 'string' &&
      /^[A-Za-z0-9_]{5,32}$/.test(body.group_username.replace(/^@/, ''))
    ) {
      patch.group_username = body.group_username.replace(/^@/, '')
      patch.group_chat_id = null
    }
    const { error } = await admin
      .from('telegram_group_settings')
      .update(patch)
      .eq('id', 1)
    return json(origin, error ? 500 : 200, {
      ok: !error,
      message: error ? error.message : 'Group settings saved.',
    })
  }

  if (action === 'setup_bot') {
    if (!token) {
      return json(origin, 200, {
        ok: false,
        reason: 'token_not_configured',
        message:
          'Add TELEGRAM_BOT_TOKEN in Supabase Edge Functions secrets first (never in chat).',
      })
    }
    const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
    const results: Record<string, boolean> = {}
    const wh = await tg(token, 'setWebhook', {
      url: `${supabaseUrl}/functions/v1/telegram-bot-webhook`,
      ...(webhookSecret ? { secret_token: webhookSecret } : {}),
      allowed_updates: ['message', 'chat_member', 'callback_query'],
      drop_pending_updates: true,
    })
    results.webhook = !!wh.data?.ok
    const menu = await tg(token, 'setChatMenuButton', {
      menu_button: {
        type: 'web_app',
        text: 'Open Abqi',
        web_app: { url: SITE },
      },
    })
    results.menuButton = !!menu.data?.ok
    // Read it back: setup only counts if Telegram now reports the
    // web_app "Open Abqi" button beside the text input.
    const menuReadback = await tg(token, 'getChatMenuButton', {})
    results.menuButtonVerified =
      !!menuReadback.data?.ok &&
      menuReadback.data?.result?.type === 'web_app' &&
      menuReadback.data?.result?.text === 'Open Abqi' &&
      String(menuReadback.data?.result?.web_app?.url ?? '').replace(/\/$/, '') === SITE
    const commands = await tg(token, 'setMyCommands', {
      scope: { type: 'all_private_chats' },
      commands: [
        { command: 'start', description: 'Abqi menu in the bot' },
        { command: 'menu', description: 'Main menu' },
        { command: 'register', description: 'Register: Teacher/Student/Parent (pick more than one)' },
        { command: 'roles', description: 'My roles: add or switch Teacher/Student/Parent' },
        { command: 'teachers', description: 'Find and book teachers' },
        { command: 'ads', description: 'Course ads' },
        { command: 'bookings', description: 'My bookings and payment' },
        { command: 'lessons', description: 'My lessons and video class' },
        { command: 'postad', description: 'Teacher: post course ad' },
        { command: 'myads', description: 'Teacher: my ads' },
        { command: 'requests', description: 'Teacher: booking requests' },
        { command: 'attendance', description: 'Enter attendance code' },
        { command: 'profile', description: 'My profile' },
        { command: 'avatar', description: 'Choose profile image' },
        { command: 'admin', description: 'Admin: payments and verification' },
        { command: 'announce', description: 'Admin: group announcement' },
        { command: 'help', description: 'Help and contact' },
        { command: 'verify', description: 'Teacher verification in the bot' },
        { command: 'status', description: 'My verification status' },
        { command: 'cancel', description: 'Cancel current bot flow' },
      ],
    })
    results.commands = !!commands.data?.ok
    const groupCommands = await tg(token, 'setMyCommands', {
      scope: { type: 'all_group_chats' },
      commands: [
        { command: 'teachers', description: 'Find teachers' },
        { command: 'ads', description: 'Course ads' },
        { command: 'help', description: 'Help and contact' },
      ],
    })
    results.groupCommands = !!groupCommands.data?.ok
    const desc = await tg(token, 'setMyDescription', {
      description:
        'Abqi connects students with teachers in Ethiopia. Tap Open Abqi beside the message box, or send /menu for bottom buttons. Help: 0995270894',
    })
    results.description = !!desc.data?.ok
    return json(origin, 200, {
      ok: Object.values(results).every(Boolean),
      results,
      menuButtonReadback: menuReadback.data?.ok
        ? {
            type: menuReadback.data.result?.type ?? null,
            text: menuReadback.data.result?.text ?? null,
            url: menuReadback.data.result?.web_app?.url ?? null,
          }
        : null,
      message: Object.values(results).every(Boolean)
        ? 'Bot set up: webhook, Open Abqi menu button beside the text input (verified) and commands are live. Send /start in @Abqibot for the bottom Menu/Teachers/Ads/Bookings/Lessons/Profile buttons.'
        : 'Some bot setup steps failed — the token may be invalid. Check status.',
    })
  }

  return json(origin, 400, { error: 'Unknown action.' })
})
