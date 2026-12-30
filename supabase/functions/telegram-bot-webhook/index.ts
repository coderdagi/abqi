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
      .select('id,name,role,is_disabled,telegram_id')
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
    const gated = ['start', 'teachers', 'ads', 'bookings', 'lessons', 'help', 'verify', 'status']
    if (!gated.includes(command)) command = 'help'
    if (!(await gateOrPrompt(chatId, telegramId, am, command))) return
    if (command === 'verify') return startVerify(chatId, telegramId, am)
    if (command === 'status') return sendStatus(chatId, telegramId, am)
    return showPage(chatId, telegramId, am, command)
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
      L(am, 'Your verification session expired (60 minutes). Send /verify to continue — uploaded documents are kept.', 'የማረጋገጫ ጊዜዎ አልቋል (60 ደቂቃ)። ለመቀጠል /verify ይላኩ — የተሰቀሉ ሰነዶች ይቆያሉ።')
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
    await handleSessionMessage(Number(chat.id), from.id, am, session, message as Rec)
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
    await runCommand(Number(chat.id), from.id, am, 'help')
  }
  return new Response('ok')
})
