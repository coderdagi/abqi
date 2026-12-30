/**
 * telegram-bot-webhook — bot commands + group @abqiet events.
 * Telegram calls this after the owner adds TELEGRAM_BOT_TOKEN and an admin
 * taps "Set up bot" on /admin/telegram (setWebhook with secret_token).
 * Commands: /start /teachers /ads /bookings /lessons /help
 * All links open the Mini App on @Abqibot: private chat uses web_app
 * buttons; group chat cannot, so group buttons use
 * https://t.me/Abqibot?startapp=<slug> (app routes start_param; needs
 * BotFather Configure Mini App URL https://abqi.org.et). Welcome and
 * join/leave updates cached on profiles.telegram_group_member.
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
  '/settings/notifications': 'settings_notifications',
}
function startAppParam(path: string): string {
  const clean = path.startsWith('/') ? path : '/' + path
  if (STARTAPP_SLUGS[clean]) return STARTAPP_SLUGS[clean]
  // Detail paths (e.g. /ad/<uuid>, /video-class/<uuid>): base64url,
  // only [A-Za-z0-9_-] as Telegram startapp requires. App decodes p-*.
  const b64 = btoa(clean).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return 'p-' + b64
}
function miniAppLink(path: string): string {
  return `https://t.me/${BOT_USERNAME}?startapp=${startAppParam(path)}`
}

const PAGES: Record<string, { en: string; am: string; path: string }> = {
  start: {
    en: 'Welcome to Abqi — find teachers, book lessons, pay with Telebirr or CBE.',
    am: 'ወደ አብቂ እንኳን በደህና መጡ — መምህራንን ይፈልጉ፣ ትምህርት ይያዙ፣ በቴሌብር ወይም በCBE ይክፈሉ።',
    path: '/',
  },
  teachers: { en: 'Find a teacher:', am: 'መምህር ይፈልጉ:', path: '/teachers' },
  ads: { en: 'Course ads from teachers:', am: 'ከመምህራን የትምህርት ማስታወቂያዎች:', path: '/ads' },
  bookings: { en: 'Your bookings:', am: 'ቦታ ማስያዝዎ:', path: '/bookings' },
  lessons: { en: 'Your lessons:', am: 'ትምህርቶችዎ:', path: '/my-lessons' },
  help: {
    en: 'Help: call 0995270894 or open the help center.',
    am: 'እገዛ: በ0995270894 ይደውሉ ወይም የእገዛ ማዕከሉን ይክፈቱ።',
    path: '/help-center',
  },
}

type Rec = Record<string, unknown>

async function send(token: string, payload: Rec) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {})
}

function buttons(path: string, am: boolean, isPrivate: boolean) {
  const btn = (text: string, p: string) =>
    isPrivate
      ? { text, web_app: { url: SITE + p } }
      : { text, url: miniAppLink(p) }
  return {
    inline_keyboard: [
      [btn(am ? 'አብቂን ክፈት' : 'Open Abqi', path)],
      [
        btn(am ? 'መምህራን' : 'Teachers', '/teachers'),
        btn(am ? 'ማስታወቂያዎች' : 'Course ads', '/ads'),
      ],
    ],
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('ok')
  const secret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
  if (
    secret &&
    req.headers.get('x-telegram-bot-api-secret-token') !== secret
  ) {
    return new Response('forbidden', { status: 403 })
  }
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN')
  if (!token) return new Response('ok') // graceful: nothing to send with

  let update: Rec
  try {
    update = await req.json()
  } catch {
    return new Response('ok')
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const admin =
    supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null

  // Group settings (username/chat id/welcome toggle), default @abqiet.
  let groupUsername =
    Deno.env.get('TELEGRAM_GROUP_USERNAME')?.replace(/^@/, '') || 'abqiet'
  let groupChatId: number | null = null
  let welcomeEnabled = true
  if (admin) {
    const { data } = await admin
      .from('telegram_group_settings')
      .select('group_username,group_chat_id,welcome_enabled')
      .eq('id', 1)
      .maybeSingle()
    if (data) {
      groupUsername = data.group_username as string
      groupChatId = (data.group_chat_id as number | null) ?? null
      welcomeEnabled = data.welcome_enabled !== false
    }
  }
  const isGroupChat = (chat: Rec | undefined) =>
    !!chat &&
    (chat.username === groupUsername ||
      (groupChatId !== null && chat.id === groupChatId))

  async function cacheMembership(telegramId: number, member: boolean) {
    if (!admin) return
    await admin
      .from('profiles')
      .update({
        telegram_group_member: member,
        telegram_group_checked_at: new Date().toISOString(),
      })
      .eq('telegram_id', telegramId)
  }

  // chat_member updates: join/leave in the group.
  const chatMember = update.chat_member as Rec | undefined
  if (chatMember) {
    const chat = chatMember.chat as Rec | undefined
    const newMember = chatMember.new_chat_member as Rec | undefined
    const user = newMember?.user as Rec | undefined
    if (isGroupChat(chat) && typeof user?.id === 'number' && !user.is_bot) {
      const status = String(newMember?.status ?? '')
      const member =
        ['creator', 'administrator', 'member'].includes(status) ||
        (status === 'restricted' && newMember?.is_member === true)
      await cacheMembership(user.id, member)
    }
    return new Response('ok')
  }

  const message = update.message as Rec | undefined
  const chat = message?.chat as Rec | undefined
  const from = message?.from as Rec | undefined
  if (!chat?.id) return new Response('ok')
  const isPrivate = chat.type === 'private'

  // Remember the group chat id the first time the bot sees the group.
  if (admin && isGroupChat(chat) && groupChatId === null) {
    await admin
      .from('telegram_group_settings')
      .update({ group_chat_id: chat.id, updated_at: new Date().toISOString() })
      .eq('id', 1)
  }

  // New members in @abqiet: cache membership + welcome.
  const newMembers = message?.new_chat_members as Rec[] | undefined
  if (newMembers?.length && isGroupChat(chat)) {
    for (const member of newMembers) {
      if (typeof member.id === 'number' && !member.is_bot) {
        await cacheMembership(member.id, true)
      }
    }
    const humans = newMembers.filter((m) => !m.is_bot)
    if (welcomeEnabled && humans.length) {
      const names = humans
        .map((m) => String(m.first_name ?? 'there'))
        .join(', ')
      await send(token, {
        chat_id: chat.id,
        text:
          `👋 Welcome ${names} to Abqi Platform!\n` +
          'Find teachers, book lessons, pay with Telebirr or CBE. ' +
          'Teachers: post your course ad free — new ads are announced here.\n' +
          'እንኳን ወደ አብቂ በደህና መጡ! Help: 0995270894',
        reply_markup: buttons('/ads', false, false),
      })
    }
    return new Response('ok')
  }

  const left = message?.left_chat_member as Rec | undefined
  if (left && isGroupChat(chat) && typeof left.id === 'number' && !left.is_bot) {
    await cacheMembership(left.id, false)
    return new Response('ok')
  }

  const text = typeof message?.text === 'string' ? message.text.trim() : ''
  if (!text.startsWith('/')) return new Response('ok')

  const command = text.slice(1).split(/[\s@]/)[0].toLowerCase()
  const page = PAGES[command] ?? PAGES.help
  const am = from?.language_code === 'am'

  await send(token, {
    chat_id: chat.id,
    text: am ? page.am : page.en,
    reply_markup: buttons(page.path, am, isPrivate),
  })
  return new Response('ok')
})
