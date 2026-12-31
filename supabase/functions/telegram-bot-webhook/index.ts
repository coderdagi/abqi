/**
 * telegram-bot-webhook — bot commands, @abqiet group gate, teacher
 * verification via bot, and group join/leave events.
 *
 * Gate: in a private chat, /start (and /teachers /ads /bookings /lessons
 * /help /verify /status) first checks @abqiet membership with
 * getChatMember. Non-members get a Join group button + an
 * "I joined — Recheck" callback; Mini App buttons are only sent after
 * membership is verified. Owner/admin profiles bypass. If membership
 * cannot be verified (Telegram error), no Mini App button is sent.
 *
 * /verify: conversation state machine in telegram_bot_sessions
 * (service-role only, 60-minute expiry, /cancel). Only the Telegram
 * account linked to a teacher profile (profiles.telegram_id) can act on
 * that profile. Documents are downloaded via Bot API getFile (token only
 * from the Supabase secret, never logged, no document URLs sent in chat),
 * validated (PDF/JPG/PNG/WebP, <=10 MB), stored in the private
 * teacher-documents bucket under the teacher's own folder and recorded in
 * teacher_documents — the same store as web /teacher-verification.
 * Submitting only reaches 'pending'; admin still approves in
 * Admin -> Teachers. The bot never auto-verifies.
 *
 * All links open the Mini App on @Abqibot: private chat uses web_app
 * buttons; group chat cannot, so group buttons use
 * https://t.me/Abqibot?startapp=<slug> (needs BotFather Configure Mini
 * App URL https://abqi.org.et).
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SITE = 'https://abqi.org.et'
const BOT_USERNAME = 'Abqibot'
const SESSION_MINUTES = 60
const MAX_DOC_BYTES = 10 * 1024 * 1024
const DOC_MIMES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const PRESET_AREAS = [
  'Bole, Addis Ababa',
  'Kazanchis, Addis Ababa',
  'Piassa, Addis Ababa',
  'Sarbet, Addis Ababa',
  'Megenagna, Addis Ababa',
  'Gerji, Addis Ababa',
  'Summit, Addis Ababa',
  'Kality, Addis Ababa',
  'Approved area · online first',
]
const PRICE_TYPES = ['hour', 'lesson', 'week', 'month', 'course']
const DOC_STEPS = ['id_front', 'id_back', 'selfie_id', 'cv'] as const
const DOC_LABELS: Record<string, { en: string; am: string }> = {
  id_front: { en: 'ID front (photo or PDF)', am: 'የመታወቂያ ፊት (ፎቶ ወይም PDF)' },
  id_back: { en: 'ID back (photo or PDF)', am: 'የመታወቂያ ጀርባ (ፎቶ ወይም PDF)' },
  selfie_id: {
    en: 'Selfie holding your ID (photo)',
    am: 'መታወቂያዎን ይዘው ሴልፊ (ፎቶ)',
  },
  cv: { en: 'CV (PDF or photo)', am: 'ሲቪ (PDF ወይም ፎቶ)' },
}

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
  '/teacher-verification': 'teacher_verification',
}
function startAppParam(path: string): string {
  const clean = path.startsWith('/') ? path : '/' + path
  if (STARTAPP_SLUGS[clean]) return STARTAPP_SLUGS[clean]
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
    en: 'Help: call 0995270894 or open the help center.\nTeachers: /verify to get verified here in the bot, /status to check your verification.',
    am: 'እገዛ: በ0995270894 ይደውሉ ወይም የእገዛ ማዕከሉን ይክፈቱ።\nመምህራን: እዚህ በቦቱ ለማረጋገጥ /verify፣ ሁኔታዎን ለማየት /status።',
    path: '/help-center',
  },
}

type Rec = Record<string, unknown>
// deno-lint-ignore no-explicit-any
type Admin = any

async function tg(token: string, method: string, payload: Rec) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => null)
    return { ok: Boolean(data?.ok), result: data?.result as Rec | undefined }
  } catch {
    return { ok: false, result: undefined }
  }
}

async function send(token: string, chatId: number, text: string, replyMarkup?: Rec) {
  await tg(token, 'sendMessage', {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  })
}

function appButtons(path: string, am: boolean, isPrivate: boolean, showVerify: boolean) {
  const btn = (text: string, p: string) =>
    isPrivate ? { text, web_app: { url: SITE + p } } : { text, url: miniAppLink(p) }
  const rows: Rec[][] = [
    [btn(am ? 'አብቂን ክፈት' : 'Open Abqi', path)],
    [
      btn(am ? 'መምህራን' : 'Teachers', '/teachers'),
      btn(am ? 'ማስታወቂያዎች' : 'Course ads', '/ads'),
    ],
  ]
  if (showVerify && isPrivate) {
    rows.push([
      {
        text: am ? '✅ እንደ መምህር ተረጋግጥ (/verify)' : '✅ Teacher verification (/verify)',
        callback_data: 'verify_start',
      },
    ])
  }
  return { inline_keyboard: rows }
}

function gateButtons(groupUsername: string, am: boolean, command: string) {
  return {
    inline_keyboard: [
      [
        {
          text: am ? `👥 @${groupUsername} ቡድንን ተቀላቀል` : `👥 Join @${groupUsername} group`,
          url: `https://t.me/${groupUsername}`,
        },
      ],
      [
        {
          text: am ? '✅ ተቀላቅያለሁ — እንደገና አረጋግጥ' : '✅ I joined — Recheck',
          callback_data: `gate_recheck:${command}`,
        },
      ],
    ],
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('ok')
  const secret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
  if (secret && req.headers.get('x-telegram-bot-api-secret-token') !== secret) {
    return new Response('forbidden', { status: 403 })
  }
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN')
  if (!token) return new Response('ok')

  let update: Rec
  try {
    update = await req.json()
  } catch {
    return new Response('ok')
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const admin: Admin | null =
    supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null

  let groupUsername =
    Deno.env.get('TELEGRAM_GROUP_USERNAME')?.replace(/^@/, '') || 'abqiet'
  let groupChatId: number | null = null
  let welcomeEnabled = true
  let gateEnabled = true
  if (admin) {
    const { data } = await admin
      .from('telegram_group_settings')
      .select('group_username,group_chat_id,welcome_enabled,gate_enabled')
      .eq('id', 1)
      .maybeSingle()
    if (data) {
      groupUsername = data.group_username as string
      groupChatId = (data.group_chat_id as number | null) ?? null
      welcomeEnabled = data.welcome_enabled !== false
      gateEnabled = data.gate_enabled !== false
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

  async function profileFor(telegramId: number) {
    if (!admin) return null
    const { data } = await admin
      .from('profiles')
      .select('id,name,role,is_disabled,telegram_id,telegram_username,preferred_locale')
      .eq('telegram_id', telegramId)
      .maybeSingle()
    return (data as Rec | null) ?? null
  }

  /**
   * Group gate. Returns 'member' | 'not_member' | 'unknown'.
   * Owner/admin bypass when identifiable from the linked profile.
   */
  async function checkGate(telegramId: number): Promise<'member' | 'not_member' | 'unknown'> {
    if (!gateEnabled) return 'member'
    const profile = await profileFor(telegramId)
    if (profile && ['admin', 'owner'].includes(String(profile.role))) {
      return 'member'
    }
    const { ok, result } = await tg(token, 'getChatMember', {
      chat_id: groupChatId ?? `@${groupUsername}`,
      user_id: telegramId,
    })
    if (!ok || !result) return 'unknown'
    const status = String(result.status ?? '')
    const member =
      ['creator', 'administrator', 'member'].includes(status) ||
      (status === 'restricted' && result.is_member === true)
    await cacheMembership(telegramId, member)
    return member ? 'member' : 'not_member'
  }

  async function sendGatePrompt(chatId: number, am: boolean, command: string, unknown: boolean) {
    const text = unknown
      ? am
        ? `የ@${groupUsername} አባልነትዎን ማረጋገጥ አልቻልንም። መጀመሪያ ቡድኑን ይቀላቀሉ፣ ከዚያ "እንደገና አረጋግጥ" ይጫኑ።`
        : `We could not verify your @${groupUsername} membership yet. Join the group first, then tap "I joined — Recheck".`
      : am
        ? `👋 ወደ አብቂ እንኳን በደህና መጡ!\nመጀመሪያ የ@${groupUsername} ቡድንን ይቀላቀሉ — ማስታወቂያዎችና ዝመናዎች እዚያ ይለጠፋሉ። ከተቀላቀሉ በኋላ "እንደገና አረጋግጥ" ይጫኑ፣ አብቂ ይከፈትልዎታል።`
        : `👋 Welcome to Abqi!\nFirst join the @${groupUsername} group — course ads and updates are posted there. After joining, tap "I joined — Recheck" and Abqi will open for you.`
    await send(token, chatId, text, gateButtons(groupUsername, am, command))
  }

  /** Gate + page message. Returns true when the user may proceed. */
  async function gateOrPrompt(
    chatId: number,
    telegramId: number,
    am: boolean,
    command: string
  ): Promise<boolean> {
    const gate = await checkGate(telegramId)
    if (gate === 'member') return true
    await sendGatePrompt(chatId, am, command, gate === 'unknown')
    return false
  }

  // ---------- teacher verification (/verify) ----------
  const L = (am: boolean, en: string, amText: string) => (am ? amText : en)

  async function teacherRow(profileId: string) {
    if (!admin) return null
    const { data } = await admin
      .from('teachers')
      .select('*')
      .eq('user_id', profileId)
      .maybeSingle()
    return (data as Rec | null) ?? null
  }

  async function ownDocuments(profileId: string): Promise<Rec[]> {
    if (!admin) return []
    const { data } = await admin
      .from('teacher_documents')
      .select('id,doc_type,storage_path')
      .eq('teacher_id', profileId)
    return (data as Rec[] | null) ?? []
  }

  function missingSummary(row: Rec | null, docs: Rec[], am: boolean): string[] {
    const missing: string[] = []
    if (!row) return [L(am, 'teacher profile', 'የመምህር መገለጫ')]
    if (String(row.name ?? '').trim().length < 2) missing.push(L(am, 'full name', 'ሙሉ ስም'))
    const subjects = Array.isArray(row.subjects) ? row.subjects : []
    if (!subjects.length) missing.push(L(am, 'subjects', 'ትምህርቶች'))
    if (!String(row.grades ?? '').trim()) missing.push(L(am, 'grades', 'ክፍሎች'))
    if (String(row.bio ?? '').trim().length < 20) missing.push(L(am, 'bio', 'ስለ እርስዎ'))
    if (!String(row.area ?? '').trim()) missing.push(L(am, 'area', 'አካባቢ'))
    if (!row.online && !row.in_person) missing.push(L(am, 'online/in-person format', 'የትምህርት አይነት'))
    if (row.price_etb == null || !row.price_type) missing.push(L(am, 'price', 'ዋጋ'))
    for (const docType of DOC_STEPS) {
      if (!docs.some((d) => d.doc_type === docType)) {
        missing.push(am ? DOC_LABELS[docType].am : DOC_LABELS[docType].en)
      }
    }
    return missing
  }

  async function sendStatus(chatId: number, telegramId: number, am: boolean) {
    const profile = await profileFor(telegramId)
    if (!profile) {
      await send(
        token,
        chatId,
        L(
          am,
          'No Abqi account is linked to this Telegram yet. Open Abqi, register and choose Teacher first — then come back and send /verify.',
          'ከዚህ ቴሌግራም ጋር የተገናኘ የአብቂ መለያ የለም። አብቂን ይክፈቱ፣ ይመዝገቡና መምህር ይምረጡ — ከዚያ ተመልሰው /verify ይላኩ።'
        ),
        appButtons('/', am, true, false)
      )
      return
    }
    if (profile.role !== 'teacher') {
      await send(
        token,
        chatId,
        L(
          am,
          `Your Abqi account is a ${String(profile.role)} account. Teacher verification is for teacher accounts. Help: 0995270894`,
          'የአብቂ መለያዎ የመምህር መለያ አይደለም። ማረጋገጫ ለሙምህራን ብቻ ነው። እገዛ: 0995270894'
        )
      )
      return
    }
    const row = await teacherRow(String(profile.id))
    const docs = await ownDocuments(String(profile.id))
    const status = row ? String(row.verification_status ?? 'missing') : 'missing'
    if (status === 'verified') {
      await send(token, chatId, L(am, '✅ You are verified on Abqi. Your profile and course ads are public.', '✅ በአብቂ ተረጋግጠዋል። መገለጫዎና ማስታወቂያዎችዎ ለህዝብ ይታያሉ።'), appButtons('/ads', am, true, false))
      return
    }
    if (status === 'pending') {
      await send(token, chatId, L(am, '⏳ Your verification is submitted and waiting for admin review. We will message you here when it is decided.', '⏳ ማረጋገጫዎ ተልኳል፤ የአስተዳዳሪ ግምገማ እየጠበቀ ነው። ውሳኔ ሲሰጥ እዚህ እንልክልዎታለን።'))
      return
    }
    const missing = missingSummary(row, docs, am)
    const reason =
      status === 'rejected' && row?.verification_rejection_reason
        ? `\n${L(am, 'Admin reason', 'የአስተዳዳሪ ምክንያት')}: ${String(row.verification_rejection_reason)}`
        : ''
    await send(
      token,
      chatId,
      L(
        am,
        `Verification status: ${status}.${reason}\nStill needed: ${missing.join(', ') || 'nothing — send /verify to submit.'}\nSend /verify to complete it here in the bot.`,
        `የማረጋገጫ ሁኔታ: ${status}።${reason}\nአሁንም የሚያስፈልግ: ${missing.join(', ')}\nእዚህ በቦቱ ለማጠናቀቅ /verify ይላኩ።`
      )
    )
  }

  async function saveSession(telegramId: number, profileId: string, step: string, data: Rec) {
    if (!admin) return
    await admin.from('telegram_bot_sessions').upsert(
      {
        telegram_id: telegramId,
        profile_id: profileId,
        flow: 'verify',
        step,
        data,
        expires_at: new Date(Date.now() + SESSION_MINUTES * 60_000).toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'telegram_id' }
    )
  }

  async function clearSession(telegramId: number) {
    if (!admin) return
    await admin.from('telegram_bot_sessions').delete().eq('telegram_id', telegramId)
  }

  async function loadSession(telegramId: number): Promise<Rec | null> {
    if (!admin) return null
    const { data } = await admin
      .from('telegram_bot_sessions')
      .select('*')
      .eq('telegram_id', telegramId)
      .maybeSingle()
    if (!data) return null
    if (new Date(String(data.expires_at)).getTime() < Date.now()) {
      await clearSession(telegramId)
      return { expired: true }
    }
    return data as Rec
  }

  function keepHint(am: boolean, current: unknown): string {
    const value = Array.isArray(current) ? current.join(', ') : String(current ?? '')
    return value.trim()
      ? L(am, `\nCurrent: ${value}\nSend - to keep it.`, `\nአሁን ያለው: ${value}\nለማቆየት - ይላኩ።`)
      : ''
  }

  async function promptStep(
    chatId: number,
    am: boolean,
    step: string,
    data: Rec,
    profileId: string
  ) {
    const existing = (data.existing as Rec | undefined) ?? {}
    const cancelNote = L(am, '\nSend /cancel to stop.', '\nለማቆም /cancel ይላኩ።')
    const prompts: Record<string, string> = {
      name: L(am, 'Step 1/9 — Your full name:', 'ደረጃ 1/9 — ሙሉ ስምዎ:') + keepHint(am, existing.name),
      subjects: L(am, 'Step 2/9 — Subjects you teach, separated by commas (e.g. Mathematics, Physics):', 'ደረጃ 2/9 — የሚያስተምሯቸው ትምህርቶች በኮማ ለይተው (ለምሳሌ Mathematics, Physics):') + keepHint(am, existing.subjects),
      grades: L(am, 'Step 3/9 — Grades you teach (e.g. Grade 9, Grade 10, Grade 11, Grade 12):', 'ደረጃ 3/9 — የሚያስተምሯቸው ክፍሎች (ለምሳሌ Grade 9, Grade 10):') + keepHint(am, existing.grades),
      area:
        L(am, 'Step 4/9 — Your area. Reply with a number, or 0 for Other / custom address:', 'ደረጃ 4/9 — አካባቢዎ። ቁጥር ይላኩ፣ ወይም ለሌላ/የራስዎ አድራሻ 0 ይላኩ:') +
        '\n' +
        PRESET_AREAS.map((a, i) => `${i + 1}. ${a}`).join('\n') +
        `\n0. ${L(am, 'Other / custom address', 'ሌላ / የራስዎ አድራሻ')}` +
        keepHint(am, existing.area),
      custom_city: L(am, 'Your city (e.g. Hawassa):', 'ከተማዎ (ለምሳሌ ሀዋሳ):'),
      custom_sub_city: L(am, 'Your sub-city / area (e.g. Tabor). Only sub-city + city are shown publicly:', 'ክፍለ ከተማዎ / አካባቢዎ። ክፍለ ከተማና ከተማ ብቻ ለህዝብ ይታያሉ:'),
      custom_kebele: L(am, 'Kebele (optional — send - to skip). Exact address stays private:', 'ቀበሌ (አማራጭ — ለማለፍ - ይላኩ)። ትክክለኛው አድራሻ የግል ሆኖ ይቆያል:'),
      custom_landmark: L(am, 'Landmark near you (optional — send - to skip):', 'አጠገብዎ ያለ ምልክት (አማራጭ — ለማለፍ - ይላኩ):'),
      format: L(am, 'Step 5/9 — How do you teach? Reply: online, in-person, or both', 'ደረጃ 5/9 — እንዴት ያስተምራሉ? online፣ in-person ወይም both ይላኩ'),
      price: L(am, 'Step 6/9 — Your price in ETB (number only, e.g. 350):', 'ደረጃ 6/9 — ዋጋዎ በብር (ቁጥር ብቻ፣ ለምሳሌ 350):') + keepHint(am, existing.price_etb),
      price_type: L(am, 'Step 7/9 — Price type. Reply: hour, lesson, week, month, or course', 'ደረጃ 7/9 — የዋጋ አይነት። hour፣ lesson፣ week፣ month ወይም course ይላኩ'),
      bio: L(am, 'Step 8/9 — Short bio about your teaching (at least 20 characters):', 'ደረጃ 8/9 — ስለ ትምህርትዎ አጭር መግለጫ (ቢያንስ 20 ፊደላት):') + keepHint(am, existing.bio),
    }
    if (prompts[step]) {
      await send(token, chatId, prompts[step] + cancelNote)
      return
    }
    if ((DOC_STEPS as readonly string[]).includes(step)) {
      const docs = await ownDocuments(profileId)
      const has = docs.some((d) => d.doc_type === step)
      const index = DOC_STEPS.indexOf(step as (typeof DOC_STEPS)[number]) + 1
      await send(
        token,
        chatId,
        L(
          am,
          `Step 9/9 — Document ${index}/4: send your ${DOC_LABELS[step].en} as a photo or file (PDF/JPG/PNG/WebP, max 10 MB). It stays private — only Abqi admin can see it.${has ? '\nYou already uploaded this — send a new file to replace it, or send skip to keep it.' : ''}`,
          `ደረጃ 9/9 — ሰነድ ${index}/4: ${DOC_LABELS[step].am} እንደ ፎቶ ወይም ፋይል ይላኩ (PDF/JPG/PNG/WebP፣ እስከ 10 MB)። የግል ሆኖ ይቆያል — የአብቂ አስተዳዳሪ ብቻ ያየዋል።${has ? '\nይህን አስቀድመው ስቅለዋል — ለመቀየር አዲስ ፋይል ይላኩ፣ ወይም ለማቆየት skip ይላኩ።' : ''}`
        ) + cancelNote
      )
    }
  }

  async function startVerify(chatId: number, telegramId: number, am: boolean) {
    if (!admin) {
      await send(token, chatId, L(am, 'Verification is not available right now. Please use the app: /teacher-verification', 'ማረጋገጫ አሁን አይገኝም። እባክዎ መተግበሪያውን ይጠቀሙ።'))
      return
    }
    const profile = await profileFor(telegramId)
    if (!profile) {
      await send(
        token,
        chatId,
        L(
          am,
          'First register in Abqi and choose Teacher, so this Telegram is linked to your teacher account. Then send /verify here.',
          'መጀመሪያ በአብቂ ይመዝገቡና መምህር ይምረጡ፣ ይህ ቴሌግራም ከመምህር መለያዎ ጋር እንዲገናኝ። ከዚያ እዚህ /verify ይላኩ።'
        ),
        appButtons('/sign-in', am, true, false)
      )
      return
    }
    if (profile.is_disabled) {
      await send(token, chatId, L(am, 'This account is disabled. Help: 0995270894', 'ይህ መለያ ታግዷል። እገዛ: 0995270894'))
      return
    }
    if (profile.role !== 'teacher') {
      await send(
        token,
        chatId,
        L(
          am,
          `Your Abqi account is a ${String(profile.role)} account, so it cannot be verified as a teacher. If you teach, register a teacher account in the app first. Help: 0995270894`,
          'የአብቂ መለያዎ የመምህር መለያ ስላልሆነ እንደ መምህር ሊረጋገጥ አይችልም። እገዛ: 0995270894'
        )
      )
      return
    }
    const row = await teacherRow(String(profile.id))
    const status = row ? String(row.verification_status ?? 'missing') : 'missing'
    if (status === 'verified') {
      await send(token, chatId, L(am, '✅ You are already verified on Abqi.', '✅ አስቀድመው በአብቂ ተረጋግጠዋል።'), appButtons('/ads', am, true, false))
      return
    }
    const docs = await ownDocuments(String(profile.id))
    if (status === 'pending' && missingSummary(row, docs, am).length === 0) {
      await send(token, chatId, L(am, '⏳ Already submitted — waiting for admin review. Send /status any time to check.', '⏳ አስቀድሞ ተልኳል — የአስተዳዳሪ ግምገማ እየጠበቀ ነው። /status በማንኛውም ጊዜ ይላኩ።'))
      return
    }
    const existingSession = await loadSession(telegramId)
    if (existingSession && !existingSession.expired) {
      await send(token, chatId, L(am, 'Continuing your verification where you left off. Send /cancel to start again.', 'ማረጋገጫዎን ከቆሙበት እንቀጥላለን። እንደገና ለመጀመር /cancel ይላኩ።'))
      await promptStep(chatId, am, String(existingSession.step), (existingSession.data as Rec) ?? {}, String(profile.id))
      return
    }
    const data: Rec = {
      existing: row
        ? {
            name: row.name ?? '',
            subjects: row.subjects ?? [],
            grades: row.grades ?? '',
            area: row.area ?? '',
            price_etb: row.price_etb ?? '',
            price_type: row.price_type ?? '',
            bio: row.bio ?? '',
            online: Boolean(row.online),
            in_person: Boolean(row.in_person),
          }
        : {},
    }
    await saveSession(telegramId, String(profile.id), 'name', data)
    await send(
      token,
      chatId,
      L(
        am,
        '✅ Teacher verification in the bot. We will complete your profile, then collect ID front, ID back, a selfie holding your ID, and your CV. Documents are private — admin only. Admin approves in the app; the bot never verifies by itself.',
        '✅ የመምህር ማረጋገጫ በቦቱ። መገለጫዎን እናጠናቅቃለን፣ ከዚያ የመታወቂያ ፊት፣ ጀርባ፣ መታወቂያ ይዘው ሴልፊ እና ሲቪ እንወስዳለን። ሰነዶች የግል ናቸው — ለአስተዳዳሪ ብቻ።'
      )
    )
    await promptStep(chatId, am, 'name', data, String(profile.id))
  }

  async function saveProfileFromSession(profileId: string, data: Rec): Promise<string | null> {
    if (!admin) return 'unavailable'
    const existingRow = await teacherRow(profileId)
    const custom = data.custom as Rec | undefined
    const area = custom
      ? `${String(custom.subCity)}, ${String(custom.city)}`
      : String(data.area ?? '')
    const payload: Rec = {
      id: profileId,
      user_id: profileId,
      name: String(data.name ?? ''),
      subjects: data.subjects ?? [],
      grades: String(data.grades ?? ''),
      price_etb: Number(data.price_etb ?? 0),
      price_type: String(data.price_type ?? 'lesson'),
      area,
      online: Boolean(data.online),
      in_person: Boolean(data.in_person),
      bio: String(data.bio ?? ''),
      headline: existingRow?.headline ?? '',
      languages: existingRow?.languages ?? [],
      free_times: existingRow?.free_times ?? [],
      qualifications: existingRow?.qualifications ?? '',
      certifications: existingRow?.certifications ?? '',
      experience_years: existingRow?.experience_years ?? null,
      cv_url: existingRow?.cv_url ?? '',
      intro_video_url: existingRow?.intro_video_url ?? '',
      updated_at: new Date().toISOString(),
    }
    const { error } = await admin
      .from('teachers')
      .upsert(payload, { onConflict: 'user_id' })
    if (error) return error.message
    // Exact custom address: private table only (public area = sub-city, city).
    if (custom) {
      const { error: addrError } = await admin
        .from('teacher_private_addresses')
        .upsert(
          {
            user_id: profileId,
            city: String(custom.city),
            sub_city: String(custom.subCity),
            kebele: custom.kebele ? String(custom.kebele) : null,
            landmark: custom.landmark ? String(custom.landmark) : null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )
      if (addrError) return addrError.message
    } else {
      await admin.from('teacher_private_addresses').delete().eq('user_id', profileId)
    }
    return null
  }

  async function finishVerify(chatId: number, telegramId: number, profileId: string, am: boolean) {
    if (!admin) return
    const { data, error } = await admin.rpc('submit_teacher_verification_bot', {
      p_teacher_id: profileId,
    })
    if (error) {
      await send(
        token,
        chatId,
        L(
          am,
          `Could not submit yet: ${error.message}\nSend /verify to continue, or /status to see what is missing.`,
          `ገና መላክ አልተቻለም: ${error.message}\nለመቀጠል /verify ይላኩ።`
        )
      )
      return
    }
    await clearSession(telegramId)
    const result = (data as Rec | null) ?? {}
    if (result.status === 'verified') {
      await send(token, chatId, L(am, '✅ You are already verified on Abqi.', '✅ አስቀድመው ተረጋግጠዋል።'))
      return
    }
    await send(
      token,
      chatId,
      L(
        am,
        '🎉 Submitted for admin review. Your documents stay private. Admin will approve or ask for a fix — we will message you here. Send /status any time to check.',
        '🎉 ለአስተዳዳሪ ግምገማ ተልኳል። ሰነዶችዎ የግል ሆነው ይቆያሉ። አስተዳዳሪው ሲወስን እዚህ እንልክልዎታለን። /status በማንኛውም ጊዜ ይላኩ።'
      ),
      appButtons('/', am, true, false)
    )
  }

  async function handleDocument(
    chatId: number,
    telegramId: number,
    am: boolean,
    session: Rec,
    message: Rec
  ) {
    if (!admin) return
    const step = String(session.step)
    const profileId = String(session.profile_id)
    const data = (session.data as Rec) ?? {}

    // Pick the file: largest photo size, or a document.
    let fileId = ''
    let mime = ''
    let size = 0
    let fileName = ''
    const photos = message.photo as Rec[] | undefined
    const document = message.document as Rec | undefined
    if (photos?.length) {
      const largest = photos[photos.length - 1]
      fileId = String(largest.file_id ?? '')
      mime = 'image/jpeg'
      size = Number(largest.file_size ?? 0)
      fileName = `${step}.jpg`
    } else if (document) {
      fileId = String(document.file_id ?? '')
      mime = String(document.mime_type ?? '')
      size = Number(document.file_size ?? 0)
      fileName = String(document.file_name ?? `${step}`).slice(0, 255)
    }
    if (!fileId || !DOC_MIMES[mime]) {
      await send(
        token,
        chatId,
        L(
          am,
          `That file type is not accepted. Send your ${DOC_LABELS[step].en} as a photo, or a PDF/JPG/PNG/WebP file (max 10 MB).`,
          `ይህ የፋይል አይነት አይቀበልም። ${DOC_LABELS[step].am} እንደ ፎቶ ወይም PDF/JPG/PNG/WebP ፋይል ይላኩ (እስከ 10 MB)።`
        )
      )
      return
    }
    if (size > MAX_DOC_BYTES) {
      await send(token, chatId, L(am, 'That file is over 10 MB. Send a smaller photo or PDF.', 'ፋይሉ ከ10 MB በላይ ነው። ትንሽ ፋይል ይላኩ።'))
      return
    }
    // Download via Bot API. Token and file path are never logged or sent.
    const fileInfo = await tg(token, 'getFile', { file_id: fileId })
    const filePath = String(fileInfo.result?.file_path ?? '')
    if (!fileInfo.ok || !filePath) {
      await send(token, chatId, L(am, 'Telegram could not give us that file. Please send it again.', 'ፋይሉን ማግኘት አልተቻለም። እባክዎ እንደገና ይላኩ።'))
      return
    }
    let bytes: Uint8Array
    try {
      const res = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`)
      if (!res.ok) throw new Error('download failed')
      bytes = new Uint8Array(await res.arrayBuffer())
    } catch {
      await send(token, chatId, L(am, 'Download failed. Please send the file again.', 'ማውረድ አልተሳካም። ፋይሉን እንደገና ይላኩ።'))
      return
    }
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_DOC_BYTES) {
      await send(token, chatId, L(am, 'That file is empty or over 10 MB. Send a smaller photo or PDF.', 'ፋይሉ ባዶ ወይም ከ10 MB በላይ ነው።'))
      return
    }
    const ext = DOC_MIMES[mime]
    const storagePath = `${profileId}/${step}-${Date.now()}.${ext}`
    const { error: uploadError } = await admin.storage
      .from('teacher-documents')
      .upload(storagePath, bytes, { contentType: mime, upsert: false })
    if (uploadError) {
      await send(token, chatId, L(am, 'Saving the document failed. Please send it again.', 'ሰነዱን ማስቀመጥ አልተሳካም። እንደገና ይላኩ።'))
      return
    }
    const docs = await ownDocuments(profileId)
    const existingDoc = docs.find((d) => d.doc_type === step)
    const record = {
      teacher_id: profileId,
      doc_type: step,
      storage_path: storagePath,
      file_name: fileName || `${step}.${ext}`,
      mime_type: mime,
      size_bytes: bytes.byteLength,
      status: 'uploaded',
      updated_at: new Date().toISOString(),
    }
    const { error: recordError } = existingDoc
      ? await admin.from('teacher_documents').update(record).eq('id', existingDoc.id)
      : await admin.from('teacher_documents').insert(record)
    if (recordError) {
      await admin.storage.from('teacher-documents').remove([storagePath])
      await send(token, chatId, L(am, 'Saving the document failed. Please send it again.', 'ሰነዱን ማስቀመጥ አልተሳካም። እንደገና ይላኩ።'))
      return
    }
    if (existingDoc && existingDoc.storage_path !== storagePath) {
      await admin.storage
        .from('teacher-documents')
        .remove([String(existingDoc.storage_path)])
    }
    await send(token, chatId, L(am, `✅ ${DOC_LABELS[step].en} received (private).`, `✅ ${DOC_LABELS[step].am} ተቀብለናል (የግል)።`))
    await advanceDocStep(chatId, telegramId, am, profileId, step, data)
  }

  async function advanceDocStep(
    chatId: number,
    telegramId: number,
    am: boolean,
    profileId: string,
    step: string,
    data: Rec
  ) {
    const index = DOC_STEPS.indexOf(step as (typeof DOC_STEPS)[number])
    const next = DOC_STEPS[index + 1]
    if (!next) {
      await finishVerify(chatId, telegramId, profileId, am)
      return
    }
    await saveSession(telegramId, profileId, next, data)
    await promptStep(chatId, am, next, data, profileId)
  }

  async function handleSessionMessage(
    chatId: number,
    telegramId: number,
    am: boolean,
    session: Rec,
    message: Rec
  ) {
    const step = String(session.step)
    const profileId = String(session.profile_id)
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const existing = (data.existing as Rec | undefined) ?? {}
    const text = typeof message.text === 'string' ? message.text.trim() : ''
    const keep = text === '-'

    if ((DOC_STEPS as readonly string[]).includes(step)) {
      if (text.toLowerCase() === 'skip') {
        const docs = await ownDocuments(profileId)
        if (docs.some((d) => d.doc_type === step)) {
          await advanceDocStep(chatId, telegramId, am, profileId, step, data)
          return
        }
        await send(token, chatId, L(am, `You have not uploaded ${DOC_LABELS[step].en} yet — please send it as a photo or file.`, `ገና ${DOC_LABELS[step].am} አልስቀሉም — እባክዎ እንደ ፎቶ ወይም ፋይል ይላኩ።`))
        return
      }
      if (message.photo || message.document) {
        await handleDocument(chatId, telegramId, am, session, message)
        return
      }
      await promptStep(chatId, am, step, data, profileId)
      return
    }

    if (!text) {
      await promptStep(chatId, am, step, data, profileId)
      return
    }

    const invalid = async (en: string, amText: string) => {
      await send(token, chatId, L(am, en, amText))
      await promptStep(chatId, am, step, data, profileId)
    }
    const next = async (nextStep: string) => {
      await saveSession(telegramId, profileId, nextStep, data)
      await promptStep(chatId, am, nextStep, data, profileId)
    }

    switch (step) {
      case 'name': {
        const value = keep ? String(existing.name ?? '') : text
        if (value.trim().length < 2 || value.length > 80) {
          return invalid('Enter your full name (at least 2 characters).', 'ሙሉ ስምዎን ያስገቡ።')
        }
        data.name = value.trim()
        return next('subjects')
      }
      case 'subjects': {
        const value = keep
          ? (Array.isArray(existing.subjects) ? existing.subjects : [])
          : text.split(',').map((s) => s.trim()).filter(Boolean)
        if (!value.length || value.length > 10 || value.some((s: string) => s.length > 60)) {
          return invalid('Send 1–10 subjects separated by commas, e.g. Mathematics, Physics.', '1–10 ትምህርቶች በኮማ ለይተው ይላኩ።')
        }
        data.subjects = value
        return next('grades')
      }
      case 'grades': {
        const value = keep ? String(existing.grades ?? '') : text
        if (!value.trim() || value.length > 120) {
          return invalid('Send the grades you teach, e.g. Grade 9, Grade 10.', 'የሚያስተምሯቸውን ክፍሎች ይላኩ።')
        }
        data.grades = value.trim()
        return next('area')
      }
      case 'area': {
        if (keep && String(existing.area ?? '').trim()) {
          data.area = String(existing.area)
          delete data.custom
          return next('format')
        }
        const num = Number(text)
        if (text === '0' || /other|custom/i.test(text)) {
          data.custom = {}
          return next('custom_city')
        }
        const preset =
          Number.isInteger(num) && num >= 1 && num <= PRESET_AREAS.length
            ? PRESET_AREAS[num - 1]
            : PRESET_AREAS.find((a) => a.toLowerCase() === text.toLowerCase())
        if (!preset) {
          return invalid('Reply with the area number from the list, or 0 for Other / custom address.', 'ከዝርዝሩ የአካባቢ ቁጥር ይላኩ፣ ወይም ለሌላ አድራሻ 0 ይላኩ።')
        }
        data.area = preset
        delete data.custom
        return next('format')
      }
      case 'custom_city': {
        if (text.length < 2 || text.length > 60) {
          return invalid('Enter your city (e.g. Hawassa).', 'ከተማዎን ያስገቡ።')
        }
        data.custom = { ...((data.custom as Rec) ?? {}), city: text }
        return next('custom_sub_city')
      }
      case 'custom_sub_city': {
        if (text.length < 2 || text.length > 60) {
          return invalid('Enter your sub-city / area.', 'ክፍለ ከተማዎን ያስገቡ።')
        }
        data.custom = { ...((data.custom as Rec) ?? {}), subCity: text }
        return next('custom_kebele')
      }
      case 'custom_kebele': {
        if (!keep && text.length > 40) return invalid('Kebele is too long.', 'ቀበሌው በጣም ረጅም ነው።')
        data.custom = { ...((data.custom as Rec) ?? {}), kebele: keep ? '' : text }
        return next('custom_landmark')
      }
      case 'custom_landmark': {
        if (!keep && text.length > 120) return invalid('Landmark is too long.', 'ምልክቱ በጣም ረጅም ነው።')
        data.custom = { ...((data.custom as Rec) ?? {}), landmark: keep ? '' : text }
        return next('format')
      }
      case 'format': {
        const value = text.toLowerCase()
        if (!['online', 'in-person', 'in person', 'both'].includes(value)) {
          return invalid('Reply: online, in-person, or both.', 'online፣ in-person ወይም both ይላኩ።')
        }
        data.online = value === 'online' || value === 'both'
        data.in_person = value !== 'online'
        return next('price')
      }
      case 'price': {
        const value = keep ? Number(existing.price_etb) : Number(text.replace(/[^\d.]/g, ''))
        if (!Number.isFinite(value) || value < 0 || value > 1000000) {
          return invalid('Send your price in ETB as a number, e.g. 350.', 'ዋጋዎን በቁጥር ይላኩ።')
        }
        data.price_etb = Math.round(value)
        return next('price_type')
      }
      case 'price_type': {
        const value = keep ? String(existing.price_type ?? '') : text.toLowerCase().replace(/^per\s+/, '')
        if (!PRICE_TYPES.includes(value)) {
          return invalid('Reply: hour, lesson, week, month, or course.', 'hour፣ lesson፣ week፣ month ወይም course ይላኩ።')
        }
        data.price_type = value
        return next('bio')
      }
      case 'bio': {
        const value = keep ? String(existing.bio ?? '') : text
        if (value.trim().length < 20 || value.length > 1000) {
          return invalid('Write a short bio (at least 20 characters).', 'አጭር መግለጫ ይጻፉ (ቢያንስ 20 ፊደላት)።')
        }
        data.bio = value.trim()
        const saveError = await saveProfileFromSession(profileId, data)
        if (saveError) {
          await send(token, chatId, L(am, 'Saving your profile failed. Send your bio again to retry, or /cancel.', 'መገለጫዎን ማስቀመጥ አልተሳካም። እንደገና ይሞክሩ።'))
          return
        }
        await send(token, chatId, L(am, '✅ Profile saved. Now your documents (private, admin only).', '✅ መገለጫ ተቀምጧል። አሁን ሰነዶችዎ (የግል፣ ለአስተዳዳሪ ብቻ)።'))
        return next('id_front')
      }
      default: {
        await clearSession(telegramId)
        await send(token, chatId, L(am, 'Send /verify to start teacher verification.', 'ለመጀመር /verify ይላኩ።'))
      }
    }
  }

  // ---------- native bot platform ----------
  const PAY = {
    telebirr: { account: Deno.env.get('PAYMENT_TELEBIRR_ACCOUNT') || '0995270894', name: Deno.env.get('PAYMENT_TELEBIRR_NAME') || 'haregewoin G/medhin' },
    cbe: { account: Deno.env.get('PAYMENT_CBE_ACCOUNT') || '1000721004396', name: Deno.env.get('PAYMENT_CBE_NAME') || 'Dagmawi Amare' },
  }
  const kb = (rows: Rec[][]) => ({ inline_keyboard: rows })
  const cb = (text: string, data: string) => ({ text, callback_data: data.slice(0, 64) })
  const money = (n: unknown, type?: unknown) =>
    `ETB ${Number(n ?? 0).toLocaleString('en-US')}${type ? ' /' + String(type) : ''}`
  const esc = (v: unknown) => String(v ?? '').slice(0, 500)

  async function langFor(telegramId: number, fallbackAm: boolean): Promise<boolean> {
    if (!admin) return fallbackAm
    const { data } = await admin.from('profiles').select('preferred_locale').eq('telegram_id', telegramId).maybeSingle()
    if (data?.preferred_locale === 'am') return true
    if (data?.preferred_locale === 'en') return false
    return fallbackAm
  }

  async function mainMenu(chatId: number, telegramId: number, am: boolean) {
    const profile = await profileFor(telegramId)
    const role = profile ? String(profile.role) : ''
    const rows: Rec[][] = [
      [cb(L(am, '👩‍🏫 Teachers', '👩‍🏫 መምህራን'), 'm:teachers:0'), cb(L(am, '📣 Course ads', '📣 ማስታወቂያዎች'), 'm:ads:0')],
    ]
    if (profile) {
      rows.push([cb(L(am, '📚 My bookings', '📚 ቦታ ማስያዞቼ'), 'm:bookings'), cb(L(am, '🎓 My lessons', '🎓 ትምህርቶቼ'), 'm:lessons')])
      if (role === 'teacher') {
        rows.push([cb(L(am, '📥 Requests', '📥 ጥያቄዎች'), 'm:requests'), cb(L(am, '➕ Post ad', '➕ ማስታወቂያ ለጥፍ'), 'm:postad')])
        rows.push([cb(L(am, '🪪 My ads', '🪪 ማስታወቂያዎቼ'), 'm:myads'), cb('✅ /verify · /status', 'verify_start')])
      }
      if (role === 'parent') rows.push([cb(L(am, '👧 My children', '👧 ልጆቼ'), 'm:children')])
      if (['admin', 'owner'].includes(role)) {
        rows.push([cb(L(am, '💳 Admin payments', '💳 ክፍያዎች'), 'm:adminpay'), cb(L(am, '🪪 Verify teachers', '🪪 መምህራን አረጋግጥ'), 'm:adminteachers')])
        rows.push([cb(L(am, '📢 Announcement', '📢 ማስታወቂያ'), 'm:announce')])
      }
      rows.push([cb(L(am, '👤 Profile', '👤 መገለጫ'), 'm:profile'), cb(L(am, '📍 Attendance', '📍 መገኘት'), 'm:attendance')])
    } else {
      rows.push([{ text: L(am, '📝 Register (choose Teacher/Student)', '📝 ይመዝገቡ (መምህር/ተማሪ ይምረጡ)'), web_app: { url: SITE + '/sign-in' } }])
    }
    rows.push([
      cb(am ? '🇬🇧 English' : '🇪🇹 አማርኛ', am ? 'lang:en' : 'lang:am'),
      { text: L(am, '🌐 Open Mini App', '🌐 ሚኒ አፕ ክፈት'), web_app: { url: SITE } },
    ])
    const who = profile
      ? L(am, `Hello ${esc(profile.name)} (${role})`, `ሰላም ${esc(profile.name)} (${role})`)
      : L(am, 'Browse teachers and ads here. Register to book.', 'መምህራንና ማስታወቂያዎችን እዚህ ይመልከቱ። ለመያዝ ይመዝገቡ።')
    await send(token, chatId, `🎓 Abqi\n${who}\n${L(am, 'Choose:', 'ይምረጡ:')}`, kb(rows))
  }

  async function browseTeachers(chatId: number, am: boolean, page: number) {
    if (!admin) return
    const size = 5
    const { data, count } = await admin.from('teachers')
      .select('user_id,name,subjects,grades,rating,reviews,price_etb,price_type,area,online,in_person,bio', { count: 'exact' })
      .eq('verified', true).order('rating', { ascending: false })
      .range(page * size, page * size + size - 1)
    const rowsList = (data as Rec[] | null) ?? []
    if (!rowsList.length) {
      await send(token, chatId, L(am, 'No verified teachers yet. New teachers are announced in @abqiet.', 'ገና የተረጋገጡ መምህራን የሉም። አዳዲስ መምህራን በ@abqiet ይታወቃሉ።'),
        kb([[cb(L(am, '📣 Course ads', '📣 ማስታወቂያዎች'), 'm:ads:0')], [cb('⬅ Menu', 'm:menu')]]))
      return
    }
    const lines = rowsList.map((t, i) =>
      `${page * size + i + 1}. ${esc(t.name)} ⭐${Number(t.rating ?? 0).toFixed(1)} (${t.reviews ?? 0})\n${(Array.isArray(t.subjects) ? t.subjects.slice(0, 3).join(', ') : '')} · ${money(t.price_etb, t.price_type)}\n📍${esc(t.area)} ${t.online ? '· Online' : ''}${t.in_person ? ' · In person' : ''}`)
    const rows: Rec[][] = rowsList.map((t) => [cb(`👩‍🏫 ${esc(t.name).slice(0, 30)}`, `t:${t.user_id}`)])
    const nav: Rec[] = []
    if (page > 0) nav.push(cb('⬅', `m:teachers:${page - 1}`))
    if ((count ?? 0) > (page + 1) * size) nav.push(cb('➡', `m:teachers:${page + 1}`))
    if (nav.length) rows.push(nav)
    rows.push([cb('⬅ Menu', 'm:menu')])
    await send(token, chatId, `${L(am, 'Verified teachers', 'የተረጋገጡ መምህራን')} (${count ?? rowsList.length})\n\n${lines.join('\n\n')}`, kb(rows))
  }

  async function teacherDetail(chatId: number, am: boolean, teacherId: string) {
    if (!admin) return
    const { data: t } = await admin.from('teachers').select('*').eq('user_id', teacherId).eq('verified', true).maybeSingle()
    if (!t) { await send(token, chatId, L(am, 'Teacher not found or not verified yet.', 'መምህሩ አልተገኘም ወይም ገና አልተረጋገጠም።')); return }
    const { data: p } = await admin.from('profiles').select('avatar_url').eq('id', teacherId).maybeSingle()
    const text = `👩‍🏫 ${esc(t.name)} ✅\n⭐${Number(t.rating ?? 0).toFixed(1)} (${t.reviews ?? 0} reviews)\n📚 ${(Array.isArray(t.subjects) ? t.subjects.join(', ') : '')}\n🎒 ${esc(t.grades)}\n💰 ${money(t.price_etb, t.price_type)}\n📍 ${esc(t.area)}${t.online ? ' · Online' : ''}${t.in_person ? ' · In person' : ''}\n\n${esc(t.bio)}`
    const markup = kb([
      [cb(L(am, '📅 Book this teacher', '📅 ይህን መምህር ያዝ'), `book:t:${teacherId}`)],
      [cb('⬅ Teachers', 'm:teachers:0'), cb('Menu', 'm:menu')],
    ])
    if (p?.avatar_url) {
      const r = await tg(token, 'sendPhoto', { chat_id: chatId, photo: p.avatar_url, caption: text.slice(0, 1024), reply_markup: markup })
      if (r.ok) return
    }
    await send(token, chatId, text, markup)
  }

  async function browseAds(chatId: number, am: boolean, page: number) {
    if (!admin) return
    const size = 5
    const { data: ads, count } = await admin.from('teacher_ads')
      .select('*', { count: 'exact' }).eq('status', 'active')
      .order('created_at', { ascending: false }).range(page * size, page * size + size - 1)
    // Public rule: only verified teachers' ads.
    const list: Rec[] = []
    for (const ad of (ads as Rec[] | null) ?? []) {
      const { data: t } = await admin.from('teachers').select('name,verified').eq('user_id', ad.user_id).maybeSingle()
      if (t?.verified) list.push({ ...ad, teacher_name: t.name })
    }
    if (!list.length) {
      await send(token, chatId, L(am, 'No course ads yet. Verified teachers can post free with /postad.', 'ገና ማስታወቂያዎች የሉም። የተረጋገጡ መምህራን በ/postad በነጻ መለጠፍ ይችላሉ።'),
        kb([[cb('⬅ Menu', 'm:menu')]]))
      return
    }
    const lines = list.map((a, i) => `${page * size + i + 1}. ${esc(a.title)}\n📚 ${esc(a.subject)} · ${esc(a.level)} · ${money(a.price_etb, a.price_type)}\n👩‍🏫 ${esc(a.teacher_name)} 📍${esc(a.area)}`)
    const rows: Rec[][] = list.map((a) => [cb(`📣 ${esc(a.title).slice(0, 32)}`, `ad:${a.id}`)])
    const nav: Rec[] = []
    if (page > 0) nav.push(cb('⬅', `m:ads:${page - 1}`))
    if ((count ?? 0) > (page + 1) * size) nav.push(cb('➡', `m:ads:${page + 1}`))
    if (nav.length) rows.push(nav)
    rows.push([cb('⬅ Menu', 'm:menu')])
    await send(token, chatId, `${L(am, 'Course ads', 'የትምህርት ማስታወቂያዎች')}\n\n${lines.join('\n\n')}`, kb(rows))
  }

  async function adDetail(chatId: number, am: boolean, adId: string) {
    if (!admin) return
    const { data: a } = await admin.from('teacher_ads').select('*').eq('id', adId).eq('status', 'active').maybeSingle()
    if (!a) { await send(token, chatId, 'Ad not found.'); return }
    const { data: t } = await admin.from('teachers').select('name,verified').eq('user_id', a.user_id).maybeSingle()
    if (!t?.verified) { await send(token, chatId, L(am, 'This ad is not public yet (teacher not verified).', 'ይህ ማስታወቂያ ገና ለህዝብ አይደለም።')); return }
    const text = `📣 ${esc(a.title)}\n👩‍🏫 ${esc(t.name)} ✅\n📚 ${esc(a.subject)} · ${esc(a.level)}\n💰 ${money(a.price_etb, a.price_type)} · ${a.duration_minutes} min\n📍 ${esc(a.area)} · ${esc(a.format)}\n\n${esc(a.description)}`
    const markup = kb([
      [cb(L(am, '📅 Book from this ad', '📅 ከዚህ ማስታወቂያ ያዝ'), `book:ad:${adId}`)],
      [cb('⬅ Ads', 'm:ads:0'), cb('Menu', 'm:menu')],
    ])
    const img = Array.isArray(a.image_urls) ? a.image_urls[0] : null
    if (img) {
      const r = await tg(token, 'sendPhoto', { chat_id: chatId, photo: img, caption: text.slice(0, 1024), reply_markup: markup })
      if (r.ok) return
    }
    await send(token, chatId, text, markup)
  }

  const bookingLine = (b: Rec) =>
    `${esc(b.subject)} · ${esc(b.teacher_name)}\n📅 ${b.booking_date} ${esc(b.booking_time)} · ${esc(b.format)}\n👤 ${esc(b.child_name)} · ${money(b.price_etb)} (${b.price_quantity} × ${money(b.unit_price_etb, b.price_type)})\nStatus: ${b.status} · Payment: ${b.payment_status ?? 'unpaid'}`

  async function myBookings(chatId: number, telegramId: number, am: boolean, lessonsOnly: boolean) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) { await mainMenu(chatId, telegramId, am); return }
    let q = admin.from('bookings').select('*')
      .or(`parent_id.eq.${profile.id},teacher_id.eq.${profile.id}`)
      .order('booking_date', { ascending: false }).limit(10)
    if (lessonsOnly) q = q.in('status', ['confirmed', 'completed'])
    const { data } = await q
    const list = (data as Rec[] | null) ?? []
    if (!list.length) {
      await send(token, chatId, lessonsOnly
        ? L(am, 'No confirmed lessons yet.', 'ገና የተረጋገጡ ትምህርቶች የሉም።')
        : L(am, 'No bookings yet. Find a teacher to book.', 'ገና ቦታ ማስያዝ የለም። መምህር ይፈልጉ።'),
        kb([[cb('👩‍🏫 Teachers', 'm:teachers:0')], [cb('⬅ Menu', 'm:menu')]]))
      return
    }
    await send(token, chatId, list.map((b, i) => `${i + 1}. ${bookingLine(b)}`).join('\n\n'),
      kb([...list.map((b) => [cb(`📚 ${esc(b.subject).slice(0, 24)} ${b.booking_date}`, `bk:${b.id}`)]), [cb('⬅ Menu', 'm:menu')]]))
  }

  async function bookingDetail(chatId: number, telegramId: number, am: boolean, bookingId: string) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const { data: b } = await admin.from('bookings').select('*').eq('id', bookingId).maybeSingle()
    if (!b || ![b.parent_id, b.teacher_id].includes(profile.id) && !['admin', 'owner'].includes(String(profile.role))) {
      await send(token, chatId, 'Booking not found for your account.'); return
    }
    const rows: Rec[][] = []
    const mine = b.parent_id === profile.id
    const teaching = b.teacher_id === profile.id
    if (mine && b.status === 'accepted') rows.push([cb(L(am, '💳 Pay now', '💳 አሁን ክፈል'), `pay:${b.id}`)])
    if (mine && ['requested', 'accepted', 'awaiting_verification'].includes(String(b.status)))
      rows.push([cb(L(am, '❌ Cancel booking', '❌ ሰርዝ'), `cancelbk:${b.id}`)])
    if (teaching && b.status === 'requested') {
      rows.push([cb('✅ Accept', `reqacc:${b.id}`), cb('❌ Decline', `reqdec:${b.id}`)])
    }
    if (b.status === 'confirmed' && b.format === 'Online') rows.push([cb(L(am, '🎥 Video class link', '🎥 የቪዲዮ ትምህርት'), `video:${b.id}`)])
    if (b.status === 'confirmed' && b.format === 'In person') {
      if (teaching) rows.push([cb(L(am, '🔢 Open attendance code', '🔢 የመገኘት ኮድ ክፈት'), `attopen:${b.id}`)])
      if (mine) rows.push([cb(L(am, '📍 Enter attendance code', '📍 ኮድ አስገባ'), 'm:attendance')])
    }
    rows.push([cb('⬅ Bookings', 'm:bookings'), cb('Menu', 'm:menu')])
    let extra = ''
    if (b.status === 'confirmed' && b.meeting_address) extra = `\n📍 ${esc(b.meeting_address)}`
    if (b.payment_reject_reason) extra += `\n⚠️ ${esc(b.payment_reject_reason)}`
    await send(token, chatId, bookingLine(b) + extra, kb(rows))
  }

  async function videoLink(chatId: number, telegramId: number, am: boolean, bookingId: string) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const { data: b } = await admin.from('bookings').select('*').eq('id', bookingId).maybeSingle()
    if (!b || ![b.parent_id, b.teacher_id].includes(profile.id) || b.status !== 'confirmed') {
      await send(token, chatId, L(am, 'Video link is for confirmed lesson partners only.', 'የቪዲዮ አገናኝ ለተረጋገጠ ትምህርት አጋሮች ብቻ ነው።')); return
    }
    let { data: room } = await admin.from('live_rooms').select('*').eq('booking_id', bookingId).maybeSingle()
    if (!room) {
      const ins = await admin.from('live_rooms').insert({
        kind: 'lesson', booking_id: bookingId, host_id: b.teacher_id, host_name: b.teacher_name,
        title: `${b.subject} with ${b.child_name}`, subject: b.subject,
      }).select('*').single()
      room = ins.data
      if (!room) {
        const retry = await admin.from('live_rooms').select('*').eq('booking_id', bookingId).maybeSingle()
        room = retry.data
      }
    }
    if (!room) { await send(token, chatId, 'Could not open video room. Try My Lessons in the app.'); return }
    const url = `https://meet.ffmuc.net/abqi-${String(room.id).replace(/[^a-zA-Z0-9]/g, '')}#userInfo.displayName=${encodeURIComponent(String(profile.name ?? 'Abqi'))}&config.prejoinConfig.enabled=false`
    await send(token, chatId,
      L(am, '🎥 Your video class. Do not share this link publicly.', '🎥 የቪዲዮ ትምህርትዎ። ይህን አገናኝ ለህዝብ አያጋሩ።'),
      kb([[{ text: L(am, '🎥 Join video class', '🎥 ግባ'), url }], [cb('⬅ Menu', 'm:menu')]]))
  }

  // ---- generic session helpers (flow-aware) ----
  async function saveFlow(telegramId: number, profileId: string, flow: string, step: string, data: Rec) {
    if (!admin) return
    await admin.from('telegram_bot_sessions').upsert({
      telegram_id: telegramId, profile_id: profileId, flow, step, data,
      expires_at: new Date(Date.now() + SESSION_MINUTES * 60_000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'telegram_id' })
  }

  async function startBooking(chatId: number, telegramId: number, am: boolean, kind: string, id: string) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) {
      await send(token, chatId, L(am, 'Register first (choose Teacher or Student), then book here.', 'መጀመሪያ ይመዝገቡ፣ ከዚያ እዚህ ይያዙ።'),
        kb([[{ text: '📝 Register', web_app: { url: SITE + '/sign-in' } }]]))
      return
    }
    if (!['learner', 'parent'].includes(String(profile.role))) {
      await send(token, chatId, L(am, 'Only students and parents book lessons.', 'ተማሪዎችና ወላጆች ብቻ ትምህርት ይይዛሉ።')); return
    }
    let teacherId = id, adId: string | null = null, subject = '', unit = 0, type = 'lesson', teacherName = ''
    if (kind === 'ad') {
      const { data: a } = await admin.from('teacher_ads').select('*').eq('id', id).eq('status', 'active').maybeSingle()
      if (!a) { await send(token, chatId, 'Ad not found.'); return }
      teacherId = String(a.user_id); adId = id; subject = String(a.subject); unit = Number(a.price_etb); type = String(a.price_type ?? 'lesson')
    }
    const { data: t } = await admin.from('teachers').select('*').eq('user_id', teacherId).eq('verified', true).maybeSingle()
    if (!t) { await send(token, chatId, L(am, 'Teacher is not verified yet.', 'መምህሩ ገና አልተረጋገጠም።')); return }
    teacherName = String(t.name)
    if (!adId) { unit = Number(t.price_etb); type = String(t.price_type ?? 'lesson') }
    const data: Rec = { teacherId, adId, teacherName, unit, type, subject, subjects: t.subjects ?? [], area: t.area ?? '', online: !!t.online, inPerson: !!t.in_person }
    if (subject) {
      await saveFlow(telegramId, String(profile.id), 'book', 'child_or_date', data)
      await bookingNext(chatId, telegramId, am, data, profile)
    } else {
      await saveFlow(telegramId, String(profile.id), 'book', 'subject', data)
      const subs = (Array.isArray(t.subjects) ? t.subjects : []).slice(0, 8) as string[]
      await send(token, chatId, L(am, `Book ${teacherName} · ${money(unit, type)}\nChoose subject (or type it):`, `ይያዙ ${teacherName} · ${money(unit, type)}\nትምህርት ይምረጡ:`),
        kb([...subs.map((s) => [cb(`📚 ${s}`, `bsub:${subs.indexOf(s)}`)]), [cb('❌ /cancel', 'm:cancel')]]))
    }
  }

  async function bookingNext(chatId: number, telegramId: number, am: boolean, data: Rec, profile: Rec) {
    if (!admin) return
    if (profile.role === 'parent' && !data.childId) {
      const { data: kids } = await admin.from('children').select('id,name,grade').eq('parent_id', profile.id)
      const list = (kids as Rec[] | null) ?? []
      await saveFlow(telegramId, String(profile.id), 'book', 'child', data)
      if (!list.length) {
        await send(token, chatId, L(am, 'Add your child first. Send child name:', 'መጀመሪያ ልጅዎን ይጨምሩ። ስም ይላኩ:'))
        await saveFlow(telegramId, String(profile.id), 'book', 'child_name', data)
        return
      }
      await send(token, chatId, L(am, 'Who is this lesson for?', 'ይህ ትምህርት ለማን ነው?'),
        kb([...list.map((k) => [cb(`👧 ${esc(k.name)} ${esc(k.grade)}`, `bchild:${k.id}`)]), [cb('❌ /cancel', 'm:cancel')]]))
      return
    }
    await saveFlow(telegramId, String(profile.id), 'book', 'date', data)
    const days: Rec[][] = []
    for (let i = 0; i < 7; i += 2) {
      const row: Rec[] = []
      for (const j of [i, i + 1]) {
        if (j > 6) continue
        const d = new Date(Date.now() + j * 86400000)
        const iso = d.toISOString().slice(0, 10)
        row.push(cb(j === 0 ? `Today ${iso.slice(5)}` : iso, `bdate:${iso}`))
      }
      days.push(row)
    }
    await send(token, chatId, L(am, 'Choose date (or type YYYY-MM-DD):', 'ቀን ይምረጡ:'), kb([...days, [cb('❌ /cancel', 'm:cancel')]]))
  }

  async function bookingConfirmPrompt(chatId: number, telegramId: number, am: boolean, data: Rec, profile: Rec) {
    await saveFlow(telegramId, String(profile.id), 'book', 'confirm', data)
    const total = Math.round(Number(data.unit) * Number(data.quantity ?? 1))
    await send(token, chatId,
      `${L(am, 'Confirm booking?', 'ቦታ ማስያዝን ያረጋግጣሉ?')}\n👩‍🏫 ${esc(data.teacherName)}\n📚 ${esc(data.subject)}\n📅 ${data.date} ${esc(data.time)} · ${esc(data.format)}\n📍 ${esc(data.area)}\n💰 ${data.quantity} × ${money(data.unit, data.type)} = ${money(total)}\n${L(am, 'Teacher accepts first, then you pay. Admin checks payment by hand.', 'መምህሩ መጀመሪያ ይቀበላል፣ ከዚያ ይከፍላሉ።')}`,
      kb([[cb(L(am, '✅ Send request', '✅ ጥያቄ ላክ'), 'bconfirm')], [cb('❌ /cancel', 'm:cancel')]]))
  }

  async function handleBookMessage(chatId: number, telegramId: number, am: boolean, session: Rec, text: string) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const step = String(session.step)
    const bad = async (msg: string) => { await send(token, chatId, msg + '\n/cancel') }
    if (step === 'subject') {
      if (text.length < 2) return bad('Type a subject.')
      data.subject = text
      return bookingNext(chatId, telegramId, am, data, profile)
    }
    if (step === 'child_name') {
      if (text.length < 2) return bad('Type child name.')
      data.childNameNew = text
      await saveFlow(telegramId, String(profile.id), 'book', 'child_grade', data)
      await send(token, chatId, L(am, 'Child grade (e.g. Grade 9):', 'የልጁ ክፍል:')); return
    }
    if (step === 'child_grade') {
      const { data: kid, error } = await admin.rpc('bot_add_child', { p_actor: profile.id, p_name: data.childNameNew, p_grade: text })
      if (error || !kid) return bad(error?.message ?? 'Could not add child.')
      data.childId = (kid as Rec).id
      return bookingNext(chatId, telegramId, am, data, profile)
    }
    if (step === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return bad('Date must be YYYY-MM-DD.')
      data.date = text
      await saveFlow(telegramId, String(profile.id), 'book', 'time', data)
      await send(token, chatId, L(am, 'Time? Send HH:MM or HH:MM-HH:MM (e.g. 16:00-17:00)', 'ሰዓት? 16:00-17:00 ይላኩ')); return
    }
    if (step === 'time') {
      if (!/^([01]\d|2[0-3]):[0-5]\d(-([01]\d|2[0-3]):[0-5]\d)?$/.test(text)) return bad('Time must be HH:MM or HH:MM-HH:MM.')
      data.time = text
      await saveFlow(telegramId, String(profile.id), 'book', 'format', data)
      const rows: Rec[][] = []
      if (data.online) rows.push([cb('💻 Online', 'bfmt:Online')])
      if (data.inPerson) rows.push([cb('📍 In person', 'bfmt:In person')])
      if (!rows.length) rows.push([cb('💻 Online', 'bfmt:Online')], [cb('📍 In person', 'bfmt:In person')])
      await send(token, chatId, L(am, 'Format?', 'አይነት?'), kb(rows)); return
    }
    if (step === 'area') {
      if (text.length < 3) return bad('Type your area / custom address.')
      data.area = text
      await saveFlow(telegramId, String(profile.id), 'book', 'quantity', data)
      await send(token, chatId, quantityPrompt(am, data)); return
    }
    if (step === 'quantity') {
      const q = Number(text)
      if (!Number.isFinite(q) || q <= 0 || q > 100 || (data.type !== 'hour' && q !== Math.floor(q))) return bad('Send a valid quantity number.')
      data.quantity = q
      await saveFlow(telegramId, String(profile.id), 'book', 'note', data)
      await send(token, chatId, L(am, 'Note for teacher? Send - to skip.', 'ለመምህሩ ማስታወሻ? ለማለፍ - ይላኩ።')); return
    }
    if (step === 'note') {
      data.note = text === '-' ? '' : text.slice(0, 300)
      return bookingConfirmPrompt(chatId, telegramId, am, data, profile)
    }
    await send(token, chatId, L(am, 'Use the buttons above, or /cancel.', 'ከላይ ያሉትን ቁልፎች ይጠቀሙ፣ ወይም /cancel።'))
  }
  const quantityPrompt = (am: boolean, data: Rec) =>
    L(am, `How many ${data.type}s? (${money(data.unit, data.type)} each) Send a number:`, `ስንት ${data.type}? ቁጥር ይላኩ:`)

  async function handleFlowMessage(chatId: number, telegramId: number, am: boolean, session: Rec, message: Rec) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const flow = String(session.flow), step = String(session.step)
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const text = typeof message.text === 'string' ? message.text.trim() : ''
    if (flow === 'book') return handleBookMessage(chatId, telegramId, am, session, text)
    if (flow === 'pay' && step === 'reference') {
      const { error } = await admin.rpc('bot_submit_payment', {
        p_actor: profile.id, p_booking: data.bookingId, p_method: data.method, p_reference: text,
      })
      if (error) { await send(token, chatId, `⚠️ ${error.message}\n${L(am, 'Send the reference again or /cancel.', 'እንደገና ይላኩ ወይም /cancel።')}`); return }
      await clearSession(telegramId)
      await send(token, chatId, L(am, '✅ Payment reference sent. Admin checks it by hand — you will get a message when approved.', '✅ የክፍያ ማጣቀሻ ተልኳል። አስተዳዳሪው በእጅ ይፈትሻል።'),
        kb([[cb('📚 My bookings', 'm:bookings')], [cb('Menu', 'm:menu')]]))
      return
    }
    if (flow === 'attendance' && step === 'code') {
      const { error } = await admin.rpc('bot_check_in', { p_actor: profile.id, p_code: text })
      if (error) { await send(token, chatId, `⚠️ ${error.message}`); return }
      await clearSession(telegramId)
      await send(token, chatId, L(am, '✅ Checked in — waiting for teacher to confirm Present.', '✅ ገብተዋል — መምህሩ እንዲያረጋግጥ ይጠብቁ።'),
        kb([[cb('Menu', 'm:menu')]]))
      return
    }
    if (flow === 'ad') return handleAdMessage(chatId, telegramId, am, session, message)
    if (flow === 'child') {
      if (step === 'name') {
        data.name = text
        await saveFlow(telegramId, String(profile.id), 'child', 'grade', data)
        await send(token, chatId, L(am, 'Grade (e.g. Grade 9):', 'ክፍል:')); return
      }
      const { error } = await admin.rpc('bot_add_child', { p_actor: profile.id, p_name: data.name, p_grade: text })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Child added.', '✅ ልጅ ተጨምሯል።'),
        kb([[cb('👧 My children', 'm:children')], [cb('Menu', 'm:menu')]]))
      return
    }
    if (flow === 'profile') {
      if (step === 'name') {
        if (text.length < 2) { await send(token, chatId, 'Name too short.'); return }
        await admin.from('profiles').update({ name: text.slice(0, 80) }).eq('id', profile.id)
        if (profile.role === 'teacher') await admin.from('teachers').update({ name: text.slice(0, 80) }).eq('user_id', profile.id)
        await clearSession(telegramId)
        await send(token, chatId, '✅', kb([[cb('👤 Profile', 'm:profile')]])); return
      }
      if (step === 'phone') {
        await admin.from('profiles').update({ phone: text.slice(0, 30) }).eq('id', profile.id)
        await clearSession(telegramId)
        await send(token, chatId, '✅', kb([[cb('👤 Profile', 'm:profile')]])); return
      }
    }
    if (flow === 'admin_pay' && step === 'reason') {
      const { error } = await admin.rpc('bot_decide_payment', {
        p_actor: profile.id, p_booking: data.bookingId, p_approve: false, p_reason: text,
      })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Payment rejected with reason.', '✅ ክፍያ ተቀባይነት አላገኘም።'),
        kb([[cb('💳 Admin payments', 'm:adminpay')]]))
      return
    }
    if (flow === 'admin_teacher' && step === 'reason') {
      const { error } = await admin.rpc('bot_decide_teacher', {
        p_actor: profile.id, p_teacher: data.teacherId, p_approve: false, p_reason: text,
      })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : '✅ Teacher rejected with reason.',
        kb([[cb('🪪 Verify teachers', 'm:adminteachers')]]))
      return
    }
    if (flow === 'announce' && step === 'text') {
      if (text.length < 5) { await send(token, chatId, 'Announcement too short.'); return }
      const { error } = await admin.from('telegram_group_posts').insert({
        kind: 'announcement', text: text.slice(0, 2000),
        buttons: [
          [{ text: '🎓 Open Abqi', url: miniAppLink('/') }],
          [{ text: '👩‍🏫 Teachers', url: miniAppLink('/teachers') }, { text: '📣 Course ads', url: miniAppLink('/ads') }],
        ],
        status: 'pending',
      })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Announcement queued for @abqiet group.', '✅ ማስታወቂያ ለ@abqiet ተዘጋጅቷል።'),
        kb([[cb('Menu', 'm:menu')]]))
      return
    }
    await send(token, chatId, L(am, 'Use the buttons, or /cancel then /menu.', 'ቁልፎችን ይጠቀሙ፣ ወይም /cancel።'))
  }

  async function handleAdMessage(chatId: number, telegramId: number, am: boolean, session: Rec, message: Rec) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const step = String(session.step)
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const text = typeof message.text === 'string' ? message.text.trim() : ''
    const nextStep = async (s: string, prompt: string, markup?: Rec) => {
      await saveFlow(telegramId, String(profile.id), 'ad', s, data)
      await send(token, chatId, prompt, markup)
    }
    if (step === 'title') { data.title = text.slice(0, 120); return nextStep('subject', L(am, 'Subject (e.g. Mathematics):', 'ትምህርት:')) }
    if (step === 'subject') { data.subject = text.slice(0, 60); return nextStep('description', L(am, 'Description:', 'መግለጫ:')) }
    if (step === 'description') { data.description = text.slice(0, 1000); return nextStep('price', L(am, 'Price in ETB (number):', 'ዋጋ በብር:')) }
    if (step === 'price') {
      const n = Number(text.replace(/[^\d.]/g, ''))
      if (!Number.isFinite(n) || n <= 0) { await send(token, chatId, 'Send a price number.'); return }
      data.price = Math.round(n)
      return nextStep('price_type', L(am, 'Price type:', 'የዋጋ አይነት:'),
        kb([PRICE_TYPES.map((p) => cb(p, `adpt:${p}`))]))
    }
    if (step === 'area') { data.area = text.slice(0, 120); return nextStep('level', L(am, 'Level/grade (e.g. Grade 9-12):', 'ደረጃ/ክፍል:')) }
    if (step === 'level') {
      data.level = text.slice(0, 60)
      return nextStep('photo', L(am, 'Send a photo for the ad, or send skip:', 'ለማስታወቂያው ፎቶ ይላኩ፣ ወይም skip ይላኩ:'))
    }
    if (step === 'photo') {
      const photos = message.photo as Rec[] | undefined
      if (photos?.length) {
        // Store Telegram file_id reference via public bucket upload.
        const largest = photos[photos.length - 1]
        const info = await tg(token, 'getFile', { file_id: largest.file_id })
        const fp = String(info.result?.file_path ?? '')
        if (fp) {
          try {
            const res = await fetch(`https://api.telegram.org/file/bot${token}/${fp}`)
            const bytes = new Uint8Array(await res.arrayBuffer())
            const path = `${profile.id}/ad-${Date.now()}.jpg`
            const up = await admin.storage.from('ad-images').upload(path, bytes, { contentType: 'image/jpeg' })
            if (!up.error) {
              const { data: pub } = admin.storage.from('ad-images').getPublicUrl(path)
              data.images = [pub.publicUrl]
            }
          } catch { /* photo optional */ }
        }
      } else if (text.toLowerCase() !== 'skip') {
        await send(token, chatId, L(am, 'Send a photo or skip.', 'ፎቶ ወይም skip ይላኩ።')); return
      }
      const { data: ad, error } = await admin.rpc('bot_create_ad', {
        p_actor: profile.id, p_title: data.title, p_subject: data.subject,
        p_description: data.description, p_price: data.price, p_price_type: data.priceType ?? 'lesson',
        p_format: data.format ?? 'both', p_area: data.area, p_level: data.level,
        p_duration: 60, p_images: data.images ?? [],
      })
      await clearSession(telegramId)
      if (error) { await send(token, chatId, `⚠️ ${error.message}`); return }
      const { data: t } = await admin.from('teachers').select('verified').eq('user_id', profile.id).maybeSingle()
      await send(token, chatId,
        t?.verified
          ? L(am, '✅ Ad posted and public in Course ads.', '✅ ማስታወቂያ ተለጥፏል።')
          : L(am, '✅ Ad saved. It becomes public after admin verifies you (/verify).', '✅ ማስታወቂያ ተቀምጧል። ከተረጋገጡ በኋላ ለህዝብ ይታያል።'),
        kb([[cb('🪪 My ads', 'm:myads')], [cb('Menu', 'm:menu')]]))
      return
    }
    await send(token, chatId, L(am, 'Use the buttons, or /cancel.', 'ቁልፎችን ይጠቀሙ።'))
  }

  async function handleNativeCallback(
    chatId: number, telegramId: number, amIn: boolean, data: string
  ): Promise<boolean> {
    if (!admin) return false
    const am = await langFor(telegramId, amIn)
    const profile = await profileFor(telegramId)
    if (data === 'lang:am' || data === 'lang:en') {
      if (profile) await admin.from('profiles').update({ preferred_locale: data.slice(5) }).eq('id', profile.id)
      await mainMenu(chatId, telegramId, data === 'lang:am')
      return true
    }
    if (data === 'm:cancel') {
      await clearSession(telegramId)
      await mainMenu(chatId, telegramId, am); return true
    }
    if (data === 'm:menu') { await mainMenu(chatId, telegramId, am); return true }
    if (data.startsWith('m:teachers:')) { await browseTeachers(chatId, am, Number(data.split(':')[2] ?? 0)); return true }
    if (data.startsWith('m:ads:')) { await browseAds(chatId, am, Number(data.split(':')[2] ?? 0)); return true }
    if (data.startsWith('t:')) { await teacherDetail(chatId, am, data.slice(2)); return true }
    if (data.startsWith('ad:')) { await adDetail(chatId, am, data.slice(3)); return true }
    if (data === 'm:bookings') { await myBookings(chatId, telegramId, am, false); return true }
    if (data === 'm:lessons') { await myBookings(chatId, telegramId, am, true); return true }
    if (data.startsWith('bk:')) { await bookingDetail(chatId, telegramId, am, data.slice(3)); return true }
    if (data.startsWith('video:')) { await videoLink(chatId, telegramId, am, data.slice(6)); return true }
    if (data.startsWith('book:t:')) { await startBooking(chatId, telegramId, am, 't', data.slice(7)); return true }
    if (data.startsWith('book:ad:')) { await startBooking(chatId, telegramId, am, 'ad', data.slice(8)); return true }

    // Booking flow callbacks need an active session owned by this profile.
    const session = await loadSession(telegramId)
    const sessData: Rec = { ...(((session?.data as Rec) ?? {})) }
    if (profile && session && !session.expired && String(session.profile_id) === String(profile.id)) {
      if (data.startsWith('bsub:') && session.flow === 'book') {
        const subs = (sessData.subjects as string[]) ?? []
        sessData.subject = subs[Number(data.slice(5))] ?? ''
        await bookingNext(chatId, telegramId, am, sessData, profile); return true
      }
      if (data.startsWith('bchild:') && session.flow === 'book') {
        sessData.childId = data.slice(7)
        await bookingNext(chatId, telegramId, am, sessData, profile); return true
      }
      if (data.startsWith('bdate:') && session.flow === 'book') {
        sessData.date = data.slice(6)
        await saveFlow(telegramId, String(profile.id), 'book', 'time', sessData)
        await send(token, chatId, L(am, 'Time? Send HH:MM or HH:MM-HH:MM (e.g. 16:00-17:00)', 'ሰዓት? 16:00-17:00 ይላኩ')); return true
      }
      if (data.startsWith('bfmt:') && session.flow === 'book') {
        sessData.format = data.slice(5)
        if (sessData.format === 'In person') {
          await saveFlow(telegramId, String(profile.id), 'book', 'area', sessData)
          await send(token, chatId, L(am, `Area? Type preset or custom address. Teacher area: ${esc(sessData.area)}`, 'አካባቢ? ይጻፉ።')); return true
        }
        sessData.area = sessData.area || 'Online'
        await saveFlow(telegramId, String(profile.id), 'book', 'quantity', sessData)
        await send(token, chatId, quantityPrompt(am, sessData)); return true
      }
      if (data === 'bconfirm' && session.flow === 'book') {
        const { data: booking, error } = await admin.rpc('bot_create_booking', {
          p_actor: profile.id, p_teacher: sessData.teacherId, p_ad: sessData.adId ?? null,
          p_child: sessData.childId ?? null, p_subject: sessData.subject, p_date: sessData.date,
          p_time: sessData.time, p_format: sessData.format, p_area: sessData.area,
          p_quantity: sessData.quantity ?? 1, p_note: sessData.note ?? '',
        })
        await clearSession(telegramId)
        if (error) { await send(token, chatId, `⚠️ ${error.message}`, kb([[cb('Menu', 'm:menu')]])); return true }
        await send(token, chatId, L(am, '✅ Request sent to teacher. You pay after teacher accepts.', '✅ ጥያቄ ለሙምህሩ ተልኳል። መምህሩ ከተቀበለ በኋላ ይከፍላሉ።'),
          kb([[cb('📚 My bookings', 'm:bookings')], [cb('Menu', 'm:menu')]]))
        return true
      }
      if (data.startsWith('adpt:') && session.flow === 'ad') {
        sessData.priceType = data.slice(5)
        await saveFlow(telegramId, String(profile.id), 'ad', 'format', sessData)
        await send(token, chatId, L(am, 'Format:', 'አይነት:'),
          kb([[cb('💻 Online', 'adfmt:online'), cb('📍 In person', 'adfmt:in-person'), cb('Both', 'adfmt:both')]]))
        return true
      }
      if (data.startsWith('adfmt:') && session.flow === 'ad') {
        sessData.format = data.slice(6)
        await saveFlow(telegramId, String(profile.id), 'ad', 'area', sessData)
        await send(token, chatId, L(am, 'Area (preset or custom address — public shows area only):', 'አካባቢ:')); return true
      }
      if (data.startsWith('paym:') && session.flow === 'pay') {
        sessData.method = data.slice(5)
        await saveFlow(telegramId, String(profile.id), 'pay', 'reference', sessData)
        const m = sessData.method === 'cbe' ? PAY.cbe : PAY.telebirr
        await send(token, chatId,
          `${L(am, 'Pay to', 'ይክፈሉ')}: ${sessData.method === 'cbe' ? 'CBE' : 'Telebirr'} ${m.account} (${m.name})\n${L(am, 'Amount', 'መጠን')}: ${money(sessData.amount)}\n${L(am, 'Then send the transaction reference here. Admin checks by hand — never auto-approved.', 'ከዚያ የግብይት ማጣቀሻውን እዚህ ይላኩ።')}`)
        return true
      }
    }

    if (!profile) { await mainMenu(chatId, telegramId, am); return true }
    if (data.startsWith('pay:')) {
      const bookingId = data.slice(4)
      const { data: b } = await admin.from('bookings').select('*').eq('id', bookingId).eq('parent_id', profile.id).maybeSingle()
      if (!b || b.status !== 'accepted') { await send(token, chatId, L(am, 'Payment is after teacher accepts.', 'ክፍያ መምህሩ ከተቀበለ በኋላ ነው።')); return true }
      await saveFlow(telegramId, String(profile.id), 'pay', 'method', { bookingId, amount: b.price_etb })
      await send(token, chatId,
        `${L(am, 'Pay', 'ይክፈሉ')} ${money(b.price_etb)}\nTelebirr: ${PAY.telebirr.account} (${PAY.telebirr.name})\nCBE: ${PAY.cbe.account} (${PAY.cbe.name})\n${L(am, 'Choose how you paid:', 'እንዴት እንደከፈሉ ይምረጡ:')}`,
        kb([[cb('📱 Telebirr', 'paym:telebirr'), cb('🏦 CBE', 'paym:cbe')], [cb('❌ /cancel', 'm:cancel')]]))
      return true
    }
    if (data.startsWith('cancelbk:')) {
      const { error } = await admin.rpc('bot_cancel_booking', { p_actor: profile.id, p_booking: data.slice(9) })
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Booking cancelled.', '✅ ተሰርዟል።'),
        kb([[cb('📚 My bookings', 'm:bookings')]])); return true
    }
    if (data === 'm:requests') {
      const { data: list } = await admin.from('bookings').select('*').eq('teacher_id', profile.id).eq('status', 'requested').order('created_at', { ascending: false }).limit(10)
      const rowsList = (list as Rec[] | null) ?? []
      if (!rowsList.length) { await send(token, chatId, L(am, 'No new requests.', 'አዳዲስ ጥያቄዎች የሉም።'), kb([[cb('Menu', 'm:menu')]])); return true }
      await send(token, chatId, rowsList.map((b, i) => `${i + 1}. ${bookingLine(b)}`).join('\n\n'),
        kb([...rowsList.map((b) => [cb(`📥 ${esc(b.subject).slice(0, 24)}`, `bk:${b.id}`)]), [cb('Menu', 'm:menu')]]))
      return true
    }
    if (data.startsWith('reqacc:') || data.startsWith('reqdec:')) {
      const accept = data.startsWith('reqacc:')
      const { error } = await admin.rpc('bot_teacher_decide_booking', {
        p_actor: profile.id, p_booking: data.slice(7), p_accept: accept, p_reason: accept ? null : 'Declined by teacher',
      })
      await send(token, chatId, error ? `⚠️ ${error.message}` : accept ? '✅ Accepted — student can pay now.' : '✅ Declined.',
        kb([[cb('📥 Requests', 'm:requests')], [cb('Menu', 'm:menu')]])); return true
    }
    if (data === 'm:postad') {
      if (profile.role !== 'teacher') { await send(token, chatId, 'Only teachers post ads.'); return true }
      await saveFlow(telegramId, String(profile.id), 'ad', 'title', {})
      await send(token, chatId, L(am, '➕ Post course ad\nTitle (e.g. Grade 12 Mathematics exam prep):', '➕ ማስታወቂያ\nርዕስ:')); return true
    }
    if (data === 'm:myads') {
      const { data: list } = await admin.from('teacher_ads').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(10)
      const rowsList = (list as Rec[] | null) ?? []
      if (!rowsList.length) { await send(token, chatId, L(am, 'No ads yet.', 'ገና ማስታወቂያ የለም።'), kb([[cb('➕ Post ad', 'm:postad')], [cb('Menu', 'm:menu')]])); return true }
      await send(token, chatId, rowsList.map((a) => `📣 ${esc(a.title)} · ${money(a.price_etb, a.price_type)} · ${a.status}`).join('\n'),
        kb([...rowsList.map((a) => [cb(a.status === 'active' ? `⏸ Pause ${esc(a.title).slice(0, 20)}` : `▶ Resume ${esc(a.title).slice(0, 20)}`,
          `adstatus:${a.id}:${a.status === 'active' ? 'paused' : 'active'}`)]),
        [cb('➕ Post ad', 'm:postad')], [cb('Menu', 'm:menu')]]))
      return true
    }
    if (data.startsWith('adstatus:')) {
      const [, adId, status] = data.split(':')
      const { error } = await admin.rpc('bot_set_ad_status', { p_actor: profile.id, p_ad: adId, p_status: status })
      await send(token, chatId, error ? `⚠️ ${error.message}` : '✅', kb([[cb('🪪 My ads', 'm:myads')]])); return true
    }
    if (data === 'm:children') {
      const { data: list } = await admin.from('children').select('*').eq('parent_id', profile.id)
      const rowsList = (list as Rec[] | null) ?? []
      await send(token, chatId, rowsList.length
        ? rowsList.map((k) => `👧 ${esc(k.name)} · ${esc(k.grade)}`).join('\n')
        : L(am, 'No children added yet.', 'ገና ልጆች አልተጨመሩም።'),
        kb([[cb('➕ Add child', 'm:addchild')], [cb('Menu', 'm:menu')]])); return true
    }
    if (data === 'm:addchild') {
      await saveFlow(telegramId, String(profile.id), 'child', 'name', {})
      await send(token, chatId, L(am, 'Child name:', 'የልጁ ስም:')); return true
    }
    if (data === 'm:profile') {
      let extra = ''
      if (profile.role === 'teacher') {
        const t = await teacherRow(String(profile.id))
        if (t) extra = `\n${esc(t.name)} · ${money(t.price_etb, t.price_type)} · ${esc(t.area)}\nVerification: ${t.verification_status}`
      }
      await send(token, chatId,
        `👤 ${esc(profile.name)}\nRole: ${profile.role}${extra}\nTelegram: @${esc((profile as Rec).telegram_username ?? '')}`,
        kb([
          [cb(L(am, '✏️ Change name', '✏️ ስም ቀይር'), 'm:editname'), cb(L(am, '📞 Phone', '📞 ስልክ'), 'm:editphone')],
          ...(profile.role === 'teacher' ? [[cb('✅ /verify', 'verify_start'), cb('/status', 'm:status')]] : []),
          [cb('Menu', 'm:menu')],
        ])); return true
    }
    if (data === 'm:editname') {
      await saveFlow(telegramId, String(profile.id), 'profile', 'name', {})
      await send(token, chatId, L(am, 'New name:', 'አዲስ ስም:')); return true
    }
    if (data === 'm:editphone') {
      await saveFlow(telegramId, String(profile.id), 'profile', 'phone', {})
      await send(token, chatId, L(am, 'Phone number:', 'ስልክ ቁጥር:')); return true
    }
    if (data === 'm:status') { await sendStatus(chatId, telegramId, am); return true }
    if (data === 'm:attendance') {
      await saveFlow(telegramId, String(profile.id), 'attendance', 'code', {})
      await send(token, chatId, L(am, '📍 Send the 6-digit attendance code from your teacher:', '📍 ከሙምህርዎ የተሰጠውን 6-አሃዝ ኮድ ይላኩ:')); return true
    }
    if (data.startsWith('attopen:')) {
      const { data: rows, error } = await admin.rpc('bot_create_checkin', { p_actor: profile.id, p_booking: data.slice(8) })
      const row = Array.isArray(rows) ? rows[0] : rows
      await send(token, chatId, error ? `⚠️ ${error.message}`
        : L(am, `🔢 Attendance code: ${row.code}\nGive it to your student. It expires in 3 hours. Then confirm Present in My lessons.`,
            `🔢 የመገኘት ኮድ: ${row.code}\nለተማሪዎ ይስጡት።`),
        kb([[cb('🎓 My lessons', 'm:lessons')], [cb('Menu', 'm:menu')]])); return true
    }
    // Admin
    const staff = ['admin', 'owner'].includes(String(profile.role))
    if (data === 'm:adminpay' && staff) {
      const { data: list } = await admin.from('bookings').select('*').eq('payment_status', 'pending').order('payment_submitted_at').limit(10)
      const rowsList = (list as Rec[] | null) ?? []
      if (!rowsList.length) { await send(token, chatId, '✅ No pending payments.', kb([[cb('Menu', 'm:menu')]])); return true }
      await send(token, chatId, rowsList.map((b) => `${bookingLine(b)}\nRef: ${esc(b.payment_reference)} · ${esc(b.payment_method)}`).join('\n\n'),
        kb([...rowsList.flatMap((b) => [[
          cb(`✅ Approve ${money(b.price_etb)}`, `payapp:${b.id}`),
          cb('❌ Reject', `payrej:${b.id}`),
        ]]), [cb('Menu', 'm:menu')]])); return true
    }
    if (data.startsWith('payapp:') && staff) {
      const { error } = await admin.rpc('bot_decide_payment', { p_actor: profile.id, p_booking: data.slice(7), p_approve: true, p_reason: null })
      await send(token, chatId, error ? `⚠️ ${error.message}` : '✅ Payment approved manually. Booking confirmed.',
        kb([[cb('💳 Admin payments', 'm:adminpay')]])); return true
    }
    if (data.startsWith('payrej:') && staff) {
      await saveFlow(telegramId, String(profile.id), 'admin_pay', 'reason', { bookingId: data.slice(7) })
      await send(token, chatId, 'Rejection reason (student sees it):'); return true
    }
    if (data === 'm:adminteachers' && staff) {
      const { data: list } = await admin.from('teachers').select('*').eq('verification_status', 'pending').order('verification_submitted_at').limit(10)
      const rowsList = (list as Rec[] | null) ?? []
      if (!rowsList.length) { await send(token, chatId, '✅ No teachers waiting verification.', kb([[cb('Menu', 'm:menu')]])); return true }
      for (const t of rowsList) {
        const docs = await ownDocuments(String(t.user_id))
        await send(token, chatId,
          `🪪 ${esc(t.name)}\n📚 ${(Array.isArray(t.subjects) ? t.subjects.join(', ') : '')} · ${esc(t.grades)}\n📍 ${esc(t.area)} · ${money(t.price_etb, t.price_type)}\nDocuments: ${docs.map((d) => d.doc_type).join(', ') || 'none'}\n${esc(t.bio)}\n⚠️ View ID/CV in Admin → Teachers before approving.`,
          kb([[
            { text: '👀 View documents (Admin)', web_app: { url: SITE + '/admin/teachers' } },
          ], [
            cb('✅ Verify', `tver:${t.user_id}`), cb('❌ Reject', `trej:${t.user_id}`),
          ]]))
      }
      return true
    }
    if (data.startsWith('tver:') && staff) {
      const { error } = await admin.rpc('bot_decide_teacher', { p_actor: profile.id, p_teacher: data.slice(5), p_approve: true, p_reason: null })
      await send(token, chatId, error ? `⚠️ ${error.message}` : '✅ Teacher verified.',
        kb([[cb('🪪 Verify teachers', 'm:adminteachers')]])); return true
    }
    if (data.startsWith('trej:') && staff) {
      await saveFlow(telegramId, String(profile.id), 'admin_teacher', 'reason', { teacherId: data.slice(5) })
      await send(token, chatId, 'Rejection reason (teacher sees it):'); return true
    }
    if (data === 'm:announce' && staff) {
      await saveFlow(telegramId, String(profile.id), 'announce', 'text', {})
      await send(token, chatId, L(am, '📢 Send announcement text for @abqiet group:', '📢 ለ@abqiet ማስታወቂያ ይላኩ:')); return true
    }
    return false
  }


  // ---------- group join/leave cache ----------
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

  async function showPage(chatId: number, telegramId: number, am: boolean, command: string) {
    const page = PAGES[command] ?? PAGES.help
    const profile = await profileFor(telegramId)
    const showVerify = !profile || profile.role === 'teacher'
    await send(token, chatId, am ? page.am : page.en, appButtons(page.path, am, true, showVerify))
  }

  async function runCommand(
    chatId: number,
    telegramId: number,
    am: boolean,
    command: string
  ) {
    if (command === 'cancel') {
      await clearSession(telegramId)
      await send(token, chatId, L(am, 'Cancelled. Send /verify to start again, or /start for Abqi.', 'ተሰርዟል። እንደገና ለመጀመር /verify ይላኩ።'))
      return
    }
    const gated = ['start','menu','teachers','ads','bookings','lessons','help','verify','status','postad','myads','requests','profile','attendance','admin','announce']
    if (!gated.includes(command)) command = 'menu'
    if (!(await gateOrPrompt(chatId, telegramId, am, command))) return
    const lang = await langFor(telegramId, am)
    if (command === 'verify') return startVerify(chatId, telegramId, lang)
    if (command === 'status') return sendStatus(chatId, telegramId, lang)
    const map: Record<string,string> = {start:'m:menu',menu:'m:menu',teachers:'m:teachers:0',ads:'m:ads:0',bookings:'m:bookings',lessons:'m:lessons',postad:'m:postad',myads:'m:myads',requests:'m:requests',profile:'m:profile',attendance:'m:attendance',admin:'m:adminpay',announce:'m:announce'}
    if (command === 'help') {
      await send(token, chatId, lang ? 'እገዛ: 0995270894 · /menu · መምህራን /verify /status' : 'Help: call 0995270894 · /menu for all Abqi in the bot · Teachers /verify /status',
        kb([[cb('🎓 Menu','m:menu')],[{text:'🌐 Mini App',web_app:{url:SITE+'/help-center'}}]]))
      return
    }
    await handleNativeCallback(chatId, telegramId, lang, map[command] ?? 'm:menu')
  }

  // ---------- callback buttons ----------
  const callback = update.callback_query as Rec | undefined
  if (callback) {
    const from = callback.from as Rec | undefined
    const cbMessage = callback.message as Rec | undefined
    const cbChat = cbMessage?.chat as Rec | undefined
    const data = String(callback.data ?? '')
    await tg(token, 'answerCallbackQuery', { callback_query_id: callback.id })
    if (typeof from?.id === 'number' && typeof cbChat?.id === 'number' && cbChat.type === 'private') {
      const am = from.language_code === 'am'
      if (data.startsWith('gate_recheck:')) {
        const command = data.slice('gate_recheck:'.length) || 'start'
        const gate = await checkGate(from.id)
        if (gate === 'member') {
          await send(token, cbChat.id, L(am, '✅ Membership confirmed — welcome to Abqi!', '✅ አባልነት ተረጋግጧል — ወደ አብቂ እንኳን በደህና መጡ!'))
          await runCommand(cbChat.id, from.id, am, command)
        } else {
          await sendGatePrompt(cbChat.id, am, command, gate === 'unknown')
        }
      } else if (data === 'verify_start') {
        await runCommand(cbChat.id, from.id, am, 'verify')
      } else {
        // Native platform: group gate first for every action.
        if (await gateOrPrompt(cbChat.id, from.id, am, 'menu')) {
          const handled = await handleNativeCallback(cbChat.id, from.id, am, data)
          if (!handled) await mainMenu(cbChat.id, from.id, await langFor(from.id, am))
        }
      }
    }
    return new Response('ok')
  }

  const message = update.message as Rec | undefined
  const chat = message?.chat as Rec | undefined
  const from = message?.from as Rec | undefined
  if (!chat?.id || typeof from?.id !== 'number') return new Response('ok')
  const isPrivate = chat.type === 'private'
  const am = from.language_code === 'am'

  if (admin && isGroupChat(chat) && groupChatId === null) {
    await admin
      .from('telegram_group_settings')
      .update({ group_chat_id: chat.id, updated_at: new Date().toISOString() })
      .eq('id', 1)
  }

  const newMembers = message?.new_chat_members as Rec[] | undefined
  if (newMembers?.length && isGroupChat(chat)) {
    for (const member of newMembers) {
      if (typeof member.id === 'number' && !member.is_bot) {
        await cacheMembership(member.id, true)
      }
    }
    const humans = newMembers.filter((m) => !m.is_bot)
    if (welcomeEnabled && humans.length) {
      const names = humans.map((m) => String(m.first_name ?? 'there')).join(', ')
      await send(
        token,
        Number(chat.id),
        `👋 Welcome ${names} to Abqi Platform!\n` +
          'Find teachers, book lessons, pay with Telebirr or CBE. ' +
          'Teachers: post your course ad free — new ads are announced here. ' +
          `Open @${BOT_USERNAME} and send /start to use Abqi, /verify to get verified as a teacher.\n` +
          'እንኳን ወደ አብቂ በደህና መጡ! Help: 0995270894',
        appButtons('/ads', false, false, false)
      )
    }
    return new Response('ok')
  }

  const left = message?.left_chat_member as Rec | undefined
  if (left && isGroupChat(chat) && typeof left.id === 'number' && !left.is_bot) {
    await cacheMembership(left.id, false)
    return new Response('ok')
  }

  const text = typeof message?.text === 'string' ? message.text.trim() : ''

  if (!isPrivate) {
    // Group commands: the sender is in the group; Mini App via startapp.
    // /verify and /status belong in private chat (documents are private).
    if (text.startsWith('/')) {
      const command = text.slice(1).split(/[\s@]/)[0].toLowerCase()
      if (command === 'verify' || command === 'status') {
        await send(
          token,
          Number(chat.id),
          `Teachers: open @${BOT_USERNAME} in private chat and send /verify — documents stay private there.`,
          {
            inline_keyboard: [
              [{ text: 'Open @Abqibot', url: `https://t.me/${BOT_USERNAME}?start=verify` }],
            ],
          }
        )
        return new Response('ok')
      }
      const page = PAGES[command] ?? PAGES.help
      await send(token, Number(chat.id), am ? page.am : page.en, appButtons(page.path, am, false, false))
    }
    return new Response('ok')
  }

  // Private chat.
  if (text.startsWith('/')) {
    const command = text.slice(1).split(/[\s@]/)[0].toLowerCase()
    // /start verify deep link from the group.
    const payload = text.split(/\s+/)[1]?.toLowerCase()
    await runCommand(
      Number(chat.id),
      from.id,
      am,
      command === 'start' && payload === 'verify' ? 'verify' : command
    )
    return new Response('ok')
  }

  const session = await loadSession(from.id)
  if (session?.expired) {
    await send(
      token,
      Number(chat.id),
      L(am, 'Your session expired (60 minutes). Send /menu to continue — uploaded documents are kept.', 'የማረጋገጫ ጊዜዎ አልቋል (60 ደቂቃ)። ለመቀጠል /verify ይላኩ — የተሰቀሉ ሰነዶች ይቆያሉ።')
    )
    return new Response('ok')
  }
  if (session) {
    // Session belongs to the linked profile; re-check ownership each step.
    const profile = await profileFor(from.id)
    if (!profile || String(profile.id) !== String(session.profile_id)) {
      await clearSession(from.id)
      await send(token, Number(chat.id), L(am, 'This session does not match your Abqi account. Send /verify to start again.', 'ይህ ክፍለ ጊዜ ከመለያዎ ጋር አይዛመድም። /verify ይላኩ።'))
      return new Response('ok')
    }
    if (session.flow && session.flow !== 'verify') {
      if (await gateOrPrompt(Number(chat.id), from.id, am, 'menu')) {
        await handleFlowMessage(Number(chat.id), from.id, await langFor(from.id, am), session, message as Rec)
      }
    } else {
      await handleSessionMessage(Number(chat.id), from.id, am, session, message as Rec)
    }
    return new Response('ok')
  }

  if (message?.photo || message?.document) {
    await send(
      token,
      Number(chat.id),
      L(am, 'Send /verify first, then I will ask for each document one by one.', 'መጀመሪያ /verify ይላኩ፣ ከዚያ እያንዳንዱን ሰነድ አንድ በአንድ እጠይቃለሁ።')
    )
    return new Response('ok')
  }
  if (text) {
    await runCommand(Number(chat.id), from.id, am, 'menu')
  }
  return new Response('ok')
})
