/**
 * push-notify — sends queued Abqi notifications as native push
 * notifications to the Expo Android app (et.org.abqi.app) through the
 * Expo Push API, and reports queue/token status to staff.
 *
 * Queue: public.push_notification_queue, filled by public.notify_user()
 * (the same call that writes the in-app row and the Telegram DM queue
 * row). pg_cron pokes this function every minute when rows are due.
 *
 * Secrets (Edge Function secrets, never in repo/chat):
 *   TELEGRAM_NOTIFY_SECRET  shared secret for pg_cron dispatch calls
 *                           (same Vault value telegram-notify uses;
 *                           Edge Function secrets are project-wide)
 *   PUSH_NOTIFY_SECRET      optional override for the dispatch secret
 *   EXPO_ACCESS_TOKEN       optional; only needed if the Expo project
 *                           enables enhanced push security
 *
 * Actions (POST JSON):
 *   process  drain push_notification_queue (cron secret OR staff JWT)
 *   status   staff only: token count, queue counts, recent log
 *   test     staff only: send a test push to the caller's own devices;
 *            honest error when the caller has no registered device
 *
 * Devices register Expo push tokens in public.push_tokens via the
 * register_push_token RPC. Tokens Expo reports as DeviceNotRegistered
 * are disabled so dead devices stop receiving attempts. Nothing is
 * faked sent: a row is 'sent' only when Expo accepts a ticket.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SITE = 'https://abqi.org.et'
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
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

type Admin = ReturnType<typeof createClient>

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

interface ExpoTicket {
  status: 'ok' | 'error'
  id?: string
  message?: string
  details?: { error?: string }
}

async function callerProfile(req: Request, admin: Admin) {
  const auth = req.headers.get('authorization') ?? ''
  const jwt = auth.replace(/^Bearer\s+/i, '')
  if (!jwt) return null
  const { data, error } = await admin.auth.getUser(jwt)
  if (error || !data.user) return null
  const { data: profile } = await admin
    .from('profiles')
    .select('id, name, role')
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

/** Send one message to many Expo tokens; returns tickets in input order. */
async function sendExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<ExpoTicket[] | null> {
  const messages = tokens.map((to) => ({
    to,
    title,
    body,
    data,
    sound: 'default',
    channelId: 'default',
    priority: 'high',
  }))
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Accept-Encoding': 'gzip, deflate',
  }
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN')
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) return null
    const payload = (await res.json().catch(() => null)) as {
      data?: ExpoTicket[]
    } | null
    if (!payload || !Array.isArray(payload.data)) return null
    return payload.data
  } catch {
    return null
  }
}

async function processQueue(admin: Admin) {
  // Recover rows stuck in 'sending' from a crashed run.
  await admin
    .from('push_notification_queue')
    .update({ status: 'pending', updated_at: new Date().toISOString() })
    .eq('status', 'sending')
    .lt('updated_at', new Date(Date.now() - 10 * 60_000).toISOString())

  const { data: due } = await admin
    .from('push_notification_queue')
    .select(
      'id,user_id,event_type,title_en,body_en,title_am,body_am,link_path,attempts'
    )
    .eq('status', 'pending')
    .lte('next_attempt_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(50)
  const rows = (due ?? []) as QueueRow[]

  let sent = 0
  let failed = 0
  let skipped = 0
  for (const row of rows) {
    // Claim atomically so overlapping runs cannot double-send.
    const { data: claimed } = await admin
      .from('push_notification_queue')
      .update({ status: 'sending', updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('status', 'pending')
      .select('id')
    if (!claimed?.length) continue

    const finish = (patch: Record<string, unknown>) =>
      admin
        .from('push_notification_queue')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', row.id)

    const { data: profile } = await admin
      .from('profiles')
      .select('preferred_locale, push_notifications, is_disabled')
      .eq('id', row.user_id)
      .maybeSingle()
    if (!profile || profile.push_notifications === false || profile.is_disabled) {
      await finish({ status: 'skipped', last_error: 'opted_out_or_disabled' })
      skipped++
      continue
    }

    const { data: tokenRows } = await admin
      .from('push_tokens')
      .select('expo_push_token')
      .eq('user_id', row.user_id)
      .eq('enabled', true)
    const tokens = (tokenRows ?? []).map(
      (t) => t.expo_push_token as string
    )
    if (!tokens.length) {
      await finish({ status: 'skipped', last_error: 'no_push_token' })
      skipped++
      continue
    }

    const am = profile.preferred_locale === 'am' && row.title_am
    const title = am ? (row.title_am as string) : row.title_en
    const body = am && row.body_am ? row.body_am : row.body_en
    const tickets = await sendExpoPush(tokens, title, body, {
      url: row.link_path ?? '/notifications',
      event_type: row.event_type,
      notification_id: row.id,
    })

    if (!tickets) {
      // Expo unreachable / rejected the batch: retry with backoff,
      // give up after 5 attempts. In-app + Telegram already delivered.
      const attempts = row.attempts + 1
      if (attempts >= 5) {
        await finish({
          status: 'failed',
          attempts,
          last_error: 'expo_push_unreachable',
        })
        failed++
      } else {
        await finish({
          status: 'pending',
          attempts,
          last_error: 'expo_push_unreachable',
          next_attempt_at: new Date(
            Date.now() + attempts * 5 * 60_000
          ).toISOString(),
        })
      }
      continue
    }

    // Disable tokens Expo says are gone so they are never retried.
    for (let i = 0; i < tickets.length; i++) {
      if (tickets[i]?.details?.error === 'DeviceNotRegistered') {
        await admin
          .from('push_tokens')
          .update({ enabled: false, updated_at: new Date().toISOString() })
          .eq('expo_push_token', tokens[i])
      }
    }

    const okCount = tickets.filter((t) => t.status === 'ok').length
    if (okCount > 0) {
      await finish({
        status: 'sent',
        attempts: row.attempts + 1,
        tickets,
        last_error: null,
        sent_at: new Date().toISOString(),
      })
      sent++
    } else {
      const firstError =
        tickets.find((t) => t.status === 'error')?.details?.error ??
        'expo_ticket_error'
      await finish({
        status: 'failed',
        attempts: row.attempts + 1,
        tickets,
        last_error: firstError,
      })
      failed++
    }
  }
  return { due: rows.length, sent, failed, skipped }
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

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    return json(origin, 400, { error: 'Invalid request.' })
  }
  const action = typeof body.action === 'string' ? body.action : 'process'

  const cronSecret =
    Deno.env.get('PUSH_NOTIFY_SECRET') ??
    Deno.env.get('TELEGRAM_NOTIFY_SECRET')
  const headerSecret =
    req.headers.get('x-push-notify-secret') ??
    req.headers.get('x-telegram-notify-secret')
  const isCron = !!cronSecret && headerSecret === cronSecret
  const staff = isCron ? null : await callerStaff(req, admin)

  if (action === 'process') {
    if (!isCron && !staff) return json(origin, 403, { error: 'Staff only.' })
    return json(origin, 200, await processQueue(admin))
  }

  if (!staff) return json(origin, 403, { error: 'Staff only.' })

  if (action === 'status') {
    const { count: tokenCount } = await admin
      .from('push_tokens')
      .select('id', { count: 'exact', head: true })
      .eq('enabled', true)
    const counts: Record<string, number> = {}
    for (const status of ['pending', 'sending', 'sent', 'failed', 'skipped']) {
      const { count } = await admin
        .from('push_notification_queue')
        .select('id', { count: 'exact', head: true })
        .eq('status', status)
      counts[status] = count ?? 0
    }
    const { data: recent } = await admin
      .from('push_notification_queue')
      .select('event_type,title_en,status,last_error,created_at,sent_at')
      .order('created_at', { ascending: false })
      .limit(10)
    return json(origin, 200, {
      enabled_devices: tokenCount ?? 0,
      queue: counts,
      recent: recent ?? [],
    })
  }

  if (action === 'test') {
    const { data: tokenRows } = await admin
      .from('push_tokens')
      .select('expo_push_token')
      .eq('user_id', staff.id as string)
      .eq('enabled', true)
    const tokens = (tokenRows ?? []).map((t) => t.expo_push_token as string)
    if (!tokens.length) {
      return json(origin, 400, {
        error:
          'No registered device for your account yet. Install the Abqi app, sign in, and allow notifications first.',
      })
    }
    const tickets = await sendExpoPush(
      tokens,
      'Abqi test notification',
      'Push notifications are working on this device.',
      { url: '/notifications', event_type: 'test' }
    )
    if (!tickets) {
      return json(origin, 502, { error: 'Expo Push API unreachable.' })
    }
    return json(origin, 200, { devices: tokens.length, tickets })
  }

  return json(origin, 400, { error: 'Unknown action.' })
})
