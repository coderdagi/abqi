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
 *   setup_bot staff only: setWebhook + menu button (Mini App) + commands
 *
 * If TELEGRAM_BOT_TOKEN is missing/invalid, rows stay pending with a clear
 * last_error and in-app notifications keep working. Nothing is faked sent.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SITE = 'https://abqi.org.et'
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
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

async function callerStaff(req: Request, admin: Admin) {
  const auth = req.headers.get('authorization') ?? ''
  const jwt = auth.replace(/^Bearer\s+/i, '')
  if (!jwt) return null
  const { data, error } = await admin.auth.getUser(jwt)
  if (error || !data.user) return null
  const { data: profile } = await admin
    .from('profiles')
    .select('id, name, role, telegram_id')
    .eq('id', data.user.id)
    .maybeSingle()
  if (!profile || !['admin', 'owner'].includes(profile.role as string)) {
    return null
  }
  return profile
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
            { text: am ? 'ድረ ገጽ' : 'Website', url },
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
    return json(origin, 200, await processQueue(admin, token))
  }

  if (!staff) return json(origin, 403, { error: 'Staff only.' })

  if (action === 'status') {
    let bot: { username?: string; valid: boolean } | null = null
    let webhook: unknown = null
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
    return json(origin, 200, {
      tokenConfigured: !!token,
      bot,
      webhook,
      counts,
      telegramUsers: telegramUsers ?? 0,
      recent: recent ?? [],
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
            { text: 'Website', url: SITE },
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
      allowed_updates: ['message'],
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
    const commands = await tg(token, 'setMyCommands', {
      commands: [
        { command: 'start', description: 'Open Abqi' },
        { command: 'teachers', description: 'Find teachers' },
        { command: 'ads', description: 'Course ads' },
        { command: 'bookings', description: 'My bookings' },
        { command: 'lessons', description: 'My lessons' },
        { command: 'help', description: 'Help and contact' },
      ],
    })
    results.commands = !!commands.data?.ok
    const desc = await tg(token, 'setMyDescription', {
      description:
        'Abqi connects students with teachers in Ethiopia. Tap Open Abqi to find teachers, book lessons and pay with Telebirr or CBE. Help: 0995270894',
    })
    results.description = !!desc.data?.ok
    return json(origin, 200, {
      ok: Object.values(results).every(Boolean),
      results,
      message: Object.values(results).every(Boolean)
        ? 'Bot set up: webhook, Open Abqi menu button and commands are live.'
        : 'Some bot setup steps failed — the token may be invalid. Check status.',
    })
  }

  return json(origin, 400, { error: 'Unknown action.' })
})
