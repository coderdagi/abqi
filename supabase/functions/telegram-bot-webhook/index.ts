/**
 * telegram-bot-webhook — bot commands with Mini App (web_app) buttons.
 * Telegram calls this after the owner adds TELEGRAM_BOT_TOKEN and an admin
 * taps "Set up bot" on /admin/telegram (setWebhook with secret_token).
 * Commands: /start /teachers /ads /bookings /lessons /help
 * Every reply carries web_app buttons that open Abqi inside Telegram,
 * plus a plain website button. No user data is read here.
 */
const SITE = 'https://abqi.org.et'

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

  let update: Record<string, unknown>
  try {
    update = await req.json()
  } catch {
    return new Response('ok')
  }
  const message = update.message as Record<string, unknown> | undefined
  const chat = message?.chat as Record<string, unknown> | undefined
  const from = message?.from as Record<string, unknown> | undefined
  const text = typeof message?.text === 'string' ? message.text.trim() : ''
  if (!chat?.id || !text.startsWith('/')) return new Response('ok')

  const command = text.slice(1).split(/[\s@]/)[0].toLowerCase()
  const page = PAGES[command] ?? PAGES.help
  const am = from?.language_code === 'am'

  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chat.id,
      text: am ? page.am : page.en,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: am ? 'አብቂን ክፈት' : 'Open Abqi',
              web_app: { url: SITE + page.path },
            },
            { text: am ? 'ድረ ገጽ' : 'Website', url: SITE + page.path },
          ],
          [
            { text: am ? 'መምህራን' : 'Teachers', web_app: { url: SITE + '/teachers' } },
            { text: am ? 'ማስታወቂያዎች' : 'Course ads', web_app: { url: SITE + '/ads' } },
            { text: am ? 'ትምህርቶቼ' : 'My lessons', web_app: { url: SITE + '/my-lessons' } },
          ],
        ],
      },
    }),
  }).catch(() => {})
  return new Response('ok')
})
