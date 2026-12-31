/**
 * telegram-bot-webhook — bot commands, @abqiet group gate, teacher
 * verification via bot, and group join/leave events.
 *
 * Multi-role: profiles.role is the primary/active role and
 * profiles.additional_roles (subset of learner/parent/teacher/admin,
 * never owner) holds the rest; held roles = primary + additional.
 * /register (no account: Teacher/Student/Parent multi-select + Done
 * creates the account, primary = first chosen; existing account: held
 * roles + Add buttons) and /roles (held roles, Add missing self roles,
 * Switch active role; owner is fixed and cannot switch away). Menus are
 * the union of held roles and every action checks held roles, not just
 * the primary. The bot acts with the service role after verifying the
 * Telegram identity + group gate, so add/switch are implemented here as
 * the equivalent of add_my_role/set_active_role: self-service can only
 * add learner/parent/teacher — admin/owner are never self-granted.
 *
 * Gate: in a private chat, /start (and /teachers /ads /bookings /lessons
 * /help /verify /status /register /roles) first checks @abqiet membership with
 * getChatMember. Non-members get a Join group button + an
 * "I joined — Recheck" callback; Mini App buttons are only sent after
 * membership is verified. Owner/admin profiles bypass. If membership
 * cannot be verified (Telegram error), no Mini App button is sent.
 *
 * Every flow step (verify, booking, post ad, child, profile, pay,
 * attendance, admin, announce) carries Skip / Keep current / Edit /
 * Back / Cancel inline buttons; subjects and grades are tap-to-toggle
 * multi-select pickers with Done, and current values are shown short
 * (first 3 + "+N more"). Skip never wipes a saved value.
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
 * Bottom menu: /start and /menu send a persistent reply keyboard in
 * the text-input area (Menu / Teachers / Ads / Bookings / Lessons /
 * Profile, is_persistent + resize). Tapping a button sends its label
 * as a message, mapped back to the same command below; the chat menu
 * button beside the input (set by telegram-notify setup_bot) is the
 * "Open Abqi" Mini App web_app button.
 *
 * All links open the Mini App on @Abqibot: private chat uses web_app
 * buttons; group chat cannot, so group buttons use
 * https://t.me/Abqibot?startapp=<slug> (needs BotFather Configure Mini
 * App URL https://abqi.org.et).
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { DOC_PROMPT_IMAGES, FLOW_IMAGES } from './prompt-images.ts'
import { AVATAR_GRID, BANNER_GRID } from './defaults-images.ts'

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
// Default images (public/brand/defaults): 12 avatars + 24 ad banners.
const BANNER_LABELS = ['Mathematics','Physics','Chemistry','Biology','English','Amharic','ICT / Computer','History','Geography','Exam preparation','Music','Art','Coding','Maths shapes','Science lab','Reading','Robotics / AI','Environmental Science','Sports & health','Study plan','Mathematics zoom','Biology zoom','Coding zoom','Exam zoom']
const avatarUrl = (i: number) => `/brand/defaults/avatar-${String(i + 1).padStart(2, '0')}.svg`
const bannerUrl = (i: number) => `/brand/defaults/banner-${String(i + 1).padStart(2, '0')}.svg`
function defaultAvatarFor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return avatarUrl(h % 12)
}
function bannerForSubjectBot(subject: unknown): string {
  const s = String(subject ?? '').toLowerCase()
  const i = BANNER_LABELS.findIndex((l) => s.includes(l.toLowerCase().split(' ')[0]))
  return bannerUrl(i >= 0 ? i : 0)
}
// Same selectable subjects as web src/lib/reference-data.ts (curriculum + extra skills).
const SUBJECTS = [
  'Amharic','Afaan Oromo','Tigrinya','Somali','English','Arabic','French','Mathematics',
  'General Science','Environmental Science','Physics','Chemistry','Biology','Geography',
  'History','Social Studies','Civics and Ethical Education','Moral Education','ICT / Computer',
  'Economics','Business','Accounting','Entrepreneurship','Agriculture','Home Economics',
  'Technical Drawing','Health Education','Physical Education','Art','Music',
  'Psychology','Guitar','Vocal & singing','Music theory','Coding','Language conversation',
  'Homework help','Exam preparation',
]
/** First 30 SUBJECTS = Ethiopian curriculum (extra skills after). */
const CURRICULUM = SUBJECTS.slice(0, 30)
const GRADES = ['KG','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5','Grade 6','Grade 7',
  'Grade 8','Grade 9','Grade 10','Grade 11','Grade 12','University']
const DOC_STEPS = ['id_front', 'id_back', 'selfie_id', 'cv'] as const
const DOC_LABELS: Record<string, { en: string; am: string }> = {
  id_front: { en: 'ID front 🪪', am: 'የመታወቂያ ፊት 🪪' },
  id_back: { en: 'ID back 🔄', am: 'የመታወቂያ ጀርባ 🔄' },
  selfie_id: {
    en: 'Selfie holding ID 🤳',
    am: 'መታወቂያ ይዘው ሴልፊ 🤳',
  },
  cv: { en: 'CV 📄', am: 'ሲቪ 📄' },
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
    en: 'Help: call 0995270894 or open the help center.\n/register to join (Teacher/Student/Parent, pick more than one), /roles to add or switch roles. Teachers: /verify to get verified here in the bot, /status to check your verification.',
    am: 'እገዛ: በ0995270894 ይደውሉ ወይም የእገዛ ማዕከሉን ይክፈቱ።\nለመመዝገብ /register (መምህር/ተማሪ/ወላጅ)፣ ሚና ለመጨመር ወይም ለመቀየር /roles። መምህራን: ለማረጋገጥ /verify፣ ሁኔታዎን ለማየት /status።',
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

/** Persistent bottom keyboard in the text-input area. */
function bottomKeyboard(am: boolean): Rec {
  const btn = (text: string) => ({ text })
  return {
    keyboard: [
      [
        btn(am ? '🏠 ሜኑ' : '🏠 Menu'),
        btn(am ? '👩‍🏫 መምህራን' : '👩‍🏫 Teachers'),
        btn(am ? '📣 ማስታወቂያዎች' : '📣 Ads'),
      ],
      [
        btn(am ? '📚 ቦታ ማስያዞች' : '📚 Bookings'),
        btn(am ? '🎓 ትምህርቶች' : '🎓 Lessons'),
        btn(am ? '👤 መገለጫ' : '👤 Profile'),
      ],
    ],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: am ? 'አብቂ — ከታች ይምረጡ' : 'Abqi — choose below',
  }
}
/** Bottom-button labels (both languages) -> bot command. */
const BOTTOM_BUTTON_COMMANDS: Record<string, string> = {
  '🏠 Menu': 'menu', '🏠 ሜኑ': 'menu',
  '👩‍🏫 Teachers': 'teachers', '👩‍🏫 መምህራን': 'teachers',
  '📣 Ads': 'ads', '📣 ማስታወቂያዎች': 'ads',
  '📚 Bookings': 'bookings', '📚 ቦታ ማስያዞች': 'bookings',
  '🎓 Lessons': 'lessons', '🎓 ትምህርቶች': 'lessons',
  '👤 Profile': 'profile', '👤 መገለጫ': 'profile',
}

/** Funny sticker photo + short caption (embedded base64 JPEG). */
async function sendPromptPhoto(
  token: string, chatId: number, imageB64: string, caption: string, replyMarkup?: Rec
): Promise<boolean> {
  try {
    const bytes = Uint8Array.from(atob(imageB64), (c) => c.charCodeAt(0))
    const form = new FormData()
    form.append('chat_id', String(chatId))
    form.append('photo', new Blob([bytes], { type: 'image/jpeg' }), 'abqi.jpg')
    form.append('caption', caption.slice(0, 1024))
    if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup))
    const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: 'POST', body: form,
    })
    const data = await res.json().catch(() => null)
    return Boolean(data?.ok)
  } catch {
    return false
  }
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
    const { data, error } = await admin
      .from('profiles')
      .select('id,name,role,additional_roles,teacher_slug,is_disabled,telegram_id,telegram_username,preferred_locale,phone,avatar_url')
      .eq('telegram_id', telegramId)
      .maybeSingle()
    if (!error) return (data as Rec | null) ?? null
    // Pre-multi-role-migration fallback: never lose the profile (and with
    // it the whole bot) just because additional_roles does not exist yet.
    const legacy = await admin
      .from('profiles')
      .select('id,name,role,is_disabled,telegram_id,telegram_username,preferred_locale,phone')
      .eq('telegram_id', telegramId)
      .maybeSingle()
    const row = (legacy.data as Rec | null) ?? null
    return row ? { ...row, additional_roles: [] } : null
  }

  // ---------- multi-role helpers ----------
  /** Self-service roles, in button order. Admin/owner are never self-granted. */
  const SELF_ROLES = ['teacher', 'learner', 'parent']
  const HELD_ROLE_VALUES = ['learner', 'parent', 'teacher', 'admin']
  /** Held roles = primary (profiles.role) + additional_roles, deduped. */
  function heldRoles(profile: Rec | null | undefined): string[] {
    if (!profile) return []
    const primary = String(profile.role ?? '')
    const additional = (Array.isArray(profile.additional_roles)
      ? profile.additional_roles : [])
      .map((r) => String(r))
      .filter((r) => HELD_ROLE_VALUES.includes(r) && r !== primary)
    return [...new Set([primary, ...additional].filter(Boolean))]
  }
  /** Owner holds every role; everyone else must literally hold it. */
  function hasRole(profile: Rec | null | undefined, ...roles: string[]): boolean {
    if (!profile) return false
    if (String(profile.role) === 'owner') return true
    const held = heldRoles(profile)
    return roles.some((r) => held.includes(r))
  }
  const isStaff = (profile: Rec | null | undefined) => hasRole(profile, 'admin')
  /** Parent child rule: a parent who is not also a student books for a child. */
  const needsChild = (profile: Rec | null | undefined) =>
    !!profile && String(profile.role) !== 'owner' &&
    hasRole(profile, 'parent') && !hasRole(profile, 'learner')
  function roleLabel(am: boolean, role: string): string {
    const labels: Record<string, [string, string]> = {
      teacher: ['👩‍🏫 Teacher', '👩‍🏫 መምህር'],
      learner: ['🎓 Student', '🎓 ተማሪ'],
      parent: ['👧 Parent', '👧 ወላጅ'],
      admin: ['🛠 Admin', '🛠 አስተዳዳሪ'],
      owner: ['👑 Owner', '👑 ባለቤት'],
    }
    const pair = labels[role] ?? [role, role]
    return am ? pair[1] : pair[0]
  }
  const heldRolesText = (am: boolean, profile: Rec) =>
    heldRoles(profile)
      .map((r) => roleLabel(am, r) + (r === String(profile.role) ? ' ⭐' : ''))
      .join(' · ')

  /**
   * Group gate. Returns 'member' | 'not_member' | 'unknown'.
   * Owner/admin bypass when identifiable from the linked profile.
   */
  async function checkGate(telegramId: number): Promise<'member' | 'not_member' | 'unknown'> {
    if (!gateEnabled) return 'member'
    const profile = await profileFor(telegramId)
    if (profile && isStaff(profile)) {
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

  // ---- step navigation buttons (every flow step) ----
  const btn = (text: string, data: string) => ({ text, callback_data: data.slice(0, 64) })
  const kbOf = (rows: Rec[][]) => ({ inline_keyboard: rows.filter((r) => r.length) })
  /** Short summary: first 3 items + "+N more" (never dump a long list). */
  function shortList(value: unknown, max = 3): string {
    const arr = (Array.isArray(value) ? value : String(value ?? '').split(','))
      .map((v) => String(v).trim()).filter(Boolean)
    if (!arr.length) return ''
    return arr.slice(0, max).join(', ') + (arr.length > max ? ` +${arr.length - max} more` : '')
  }
  function shortText(value: unknown, max = 90): string {
    const t = String(value ?? '').trim()
    return t.length > max ? t.slice(0, max - 1) + '…' : t
  }
  function currentLine(am: boolean, value: unknown, isList = false): string {
    const shown = isList ? shortList(value) : shortText(value)
    return shown ? L(am, `\nCurrent: ${shown}`, `\nአሁን ያለው: ${shown}`) : ''
  }
  /**
   * Skip / Keep current / Edit / Back / Cancel rows for a flow step.
   * Keep = accept the value shown; Skip = move on without changing the
   * saved value (or use the stated default); Edit = type a new value.
   */
  /**
   * Standard button layout everywhere, always same order:
   *   ⬅ Back | ⏭ Skip | ✅ Keep
   *   ✏️ Edit | ❌ Cancel
   * Picker Done/Clear row sits directly above this.
   */
  function navRows(am: boolean, opts: { keep?: boolean; skip?: boolean; back?: boolean } = {}): Rec[][] {
    const top: Rec[] = []
    if (opts.back !== false) top.push(btn(L(am, '⬅ Back', '⬅ ተመለስ'), 'f:back'))
    if (opts.skip !== false) top.push(btn(L(am, '⏭ Skip', '⏭ ዝለል'), 'f:skip'))
    if (opts.keep !== false) top.push(btn(L(am, '✅ Keep', '✅ አቆይ'), 'f:keep'))
    return [top, [btn(L(am, '✏️ Edit', '✏️ ቀይር'), 'f:edit'), btn(L(am, '❌ Cancel', '❌ ሰርዝ'), 'f:cancel')]]
  }
  /** Toggle multi-select picker (subjects / grades), paginated, edited in place. */
  function pickerRows(
    am: boolean, items: string[], selected: string[], page: number, prefix: string, perPage = 12
  ): Rec[][] {
    const pages = Math.max(1, Math.ceil(items.length / perPage))
    const pg = Math.min(Math.max(page, 0), pages - 1)
    const slice = items.slice(pg * perPage, pg * perPage + perPage)
    const rows: Rec[][] = []
    if (prefix === 'vs') {
      const allOn = CURRICULUM.every((item) => selected.includes(item))
      rows.push([btn(
        `${allOn ? '✅ ' : ''}${L(am, '🇪🇹 All Ethiopian curriculum', '🇪🇹 ሁሉም የኢትዮጵያ ሥርዓተ ትምህርት')} (${CURRICULUM.length})`,
        `pk:${prefix}:all:${pg}`)])
    }
    for (let i = 0; i < slice.length; i += 2) {
      rows.push(slice.slice(i, i + 2).map((item, j) =>
        btn(`${selected.includes(item) ? '✅ ' : ''}${item}`, `pk:${prefix}:${pg * perPage + i + j}:${pg}`)))
    }
    if (pages > 1) {
      rows.push([
        btn('◀', `pk:${prefix}:page:${Math.max(0, pg - 1)}`),
        btn(`${pg + 1}/${pages}`, `pk:${prefix}:page:${pg}`),
        btn('▶', `pk:${prefix}:page:${Math.min(pages - 1, pg + 1)}`),
      ])
    }
    rows.push([
      btn(L(am, `✔ Done (${selected.length})`, `✔ ጨርሻለሁ (${selected.length})`), `pk:${prefix}:done`),
      btn(L(am, '🧹 Clear', '🧹 አጽዳ'), `pk:${prefix}:clear:${pg}`),
    ])
    return rows
  }
  async function editOrSend(chatId: number, messageId: number | undefined, text: string, markup: Rec) {
    if (messageId) {
      const r = await tg(token, 'editMessageText', {
        chat_id: chatId, message_id: messageId, text, reply_markup: markup,
      })
      if (r.ok) return
    }
    await send(token, chatId, text, markup)
  }

  async function teacherRow(profileId: string) {
    if (!admin) return null
    const { data } = await admin
      .from('teachers')
      .select('*')
      .eq('user_id', profileId)
      .maybeSingle()
    return (data as Rec | null) ?? null
  }

  /**
   * Unverified teachers row for a profile that holds the teacher role
   * (same minimal shape saveProfileFromSession upserts; verified stays
   * false / verification_status 'missing' until admin approves).
   * Existing rows are never touched.
   */
  async function ensureTeacherRow(profile: Rec): Promise<void> {
    if (!admin) return
    const profileId = String(profile.id)
    if (await teacherRow(profileId)) return
    await admin.from('teachers').upsert(
      {
        id: profileId,
        user_id: profileId,
        name: String(profile.name ?? ''),
        subjects: [],
        grades: '',
        price_etb: 0,
        price_type: 'lesson',
        area: '',
        online: false,
        in_person: false,
        bio: '',
        headline: '',
        languages: [],
        free_times: [],
        qualifications: '',
        certifications: '',
        experience_years: null,
        cv_url: '',
        intro_video_url: '',
        verified: false,
        verification_status: 'missing',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id', ignoreDuplicates: true }
    )
    // Teacher slug is only set by the signup trigger for a primary
    // teacher; backfill best-effort when teacher is added later.
    if (!profile.teacher_slug) {
      await admin
        .from('profiles')
        .update({ teacher_slug: profileId.replace(/-/g, '').slice(0, 10) })
        .eq('id', profileId)
        .is('teacher_slug', null)
    }
  }

  /**
   * add_my_role equivalent (service role, Telegram identity + group gate
   * already verified by the caller). Only learner/parent/teacher can be
   * self-added; admin/owner are refused here no matter what the callback
   * says. Owner already holds everything and is never rewritten.
   */
  async function addSelfRole(
    telegramId: number, role: string
  ): Promise<{ profile: Rec | null; error: string | null }> {
    if (!admin) return { profile: null, error: 'unavailable' }
    if (!SELF_ROLES.includes(role)) return { profile: null, error: 'not_self_role' }
    const profile = await profileFor(telegramId)
    if (!profile) return { profile: null, error: 'no_account' }
    if (profile.is_disabled) return { profile, error: 'disabled' }
    if (String(profile.role) === 'owner') return { profile, error: null }
    if (heldRoles(profile).includes(role)) {
      if (role === 'teacher') await ensureTeacherRow(profile)
      return { profile, error: null }
    }
    const additional = [
      ...heldRoles(profile).filter((r) => r !== String(profile.role)),
      role,
    ]
    const { error } = await admin
      .from('profiles')
      .update({ additional_roles: additional })
      .eq('id', profile.id)
      .eq('telegram_id', telegramId)
    if (error) return { profile, error: error.message }
    const fresh = (await profileFor(telegramId)) ?? { ...profile, additional_roles: additional }
    if (role === 'teacher') await ensureTeacherRow(fresh)
    return { profile: fresh, error: null }
  }

  /**
   * set_active_role equivalent: the chosen held role becomes primary and
   * the old primary moves to additional_roles (admin included, so staff
   * access is kept). Owner is fixed and cannot switch away; switching
   * can never grant a role that is not already held.
   */
  async function switchActiveRole(
    telegramId: number, role: string
  ): Promise<{ profile: Rec | null; error: string | null }> {
    if (!admin) return { profile: null, error: 'unavailable' }
    const profile = await profileFor(telegramId)
    if (!profile) return { profile: null, error: 'no_account' }
    if (profile.is_disabled) return { profile, error: 'disabled' }
    if (String(profile.role) === 'owner') return { profile, error: 'owner_fixed' }
    if (!HELD_ROLE_VALUES.includes(role) || !heldRoles(profile).includes(role)) {
      return { profile, error: 'not_held' }
    }
    if (String(profile.role) === role) return { profile, error: null }
    const additional = heldRoles(profile).filter((r) => r !== role)
    const { error } = await admin
      .from('profiles')
      .update({ role, additional_roles: additional })
      .eq('id', profile.id)
      .eq('telegram_id', telegramId)
    if (error) return { profile, error: error.message }
    return { profile: (await profileFor(telegramId)) ?? profile, error: null }
  }

  /**
   * Create the account for /register, mirroring telegram-auth: internal
   * email tg<telegram_id>@telegram.abqi.org.et, email_confirm (the
   * Telegram identity is the proof; no mailbox, no mail sent), the
   * handle_new_user trigger creates the profile with the primary role.
   * primary = first chosen role, additional_roles = the rest.
   * If the account already exists (double tap, or created in the app),
   * the chosen self roles are added instead of creating a duplicate.
   */
  async function createBotAccount(
    telegramId: number, tgUser: Rec | undefined, chosen: string[]
  ): Promise<{ profile: Rec | null; created: boolean; error: string | null }> {
    if (!admin) return { profile: null, created: false, error: 'unavailable' }
    const roles = [...new Set(chosen)].filter((r) => SELF_ROLES.includes(r))
    if (!roles.length) return { profile: null, created: false, error: 'no_role' }
    const existing = await profileFor(telegramId)
    if (existing) {
      if (existing.is_disabled) return { profile: existing, created: false, error: 'disabled' }
      for (const role of roles) await addSelfRole(telegramId, role)
      return { profile: await profileFor(telegramId), created: false, error: null }
    }
    const internalEmail = `tg${telegramId}@telegram.abqi.org.et`
    const displayName = [tgUser?.first_name, tgUser?.last_name]
      .map((v) => String(v ?? '').trim()).filter(Boolean).join(' ').slice(0, 100)
    const username = tgUser?.username ? String(tgUser.username).slice(0, 64) : null
    let userId: string | null = null
    let isNewUser = false
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: internalEmail,
        email_confirm: true,
        user_metadata: {
          name: displayName,
          role: roles[0],
          telegram_id: telegramId,
          telegram_username: username,
        },
        app_metadata: { provider: 'telegram', providers: ['telegram'] },
      })
    if (created?.user) {
      userId = created.user.id
      isNewUser = true
    } else if (createError) {
      // Auth user exists but no linked profile (e.g. created in the app
      // before linking). Find by the deterministic internal email.
      for (let page = 1; page <= 20 && !userId; page++) {
        const { data: list, error: listError } =
          await admin.auth.admin.listUsers({ page, perPage: 1000 })
        if (listError || !list?.users?.length) break
        const match = list.users.find((u: Rec) => u.email === internalEmail)
        if (match) userId = String(match.id)
        if (list.users.length < 1000) break
      }
    }
    if (!userId) return { profile: null, created: false, error: 'create_failed' }
    const { data: prior } = await admin
      .from('profiles')
      .select('id,role,additional_roles,is_disabled,telegram_id')
      .eq('id', userId)
      .maybeSingle()
    if (prior?.is_disabled) return { profile: null, created: false, error: 'disabled' }
    if (prior?.telegram_id && Number(prior.telegram_id) !== telegramId) {
      return { profile: null, created: false, error: 'create_failed' }
    }
    // Brand-new profile: primary = first chosen, rest additional.
    // Pre-existing profile: keep its primary, add the chosen roles.
    const primary = isNewUser || !prior ? roles[0] : String(prior.role)
    const additional = [...new Set([
      ...(prior && !isNewUser ? heldRoles(prior as Rec).filter((r) => r !== primary) : []),
      ...roles.filter((r) => r !== primary),
    ])]
    const { error: profileError } = await admin.from('profiles').upsert(
      {
        id: userId,
        email: internalEmail,
        name: displayName || undefined,
        role: primary,
        additional_roles: additional,
        telegram_id: telegramId,
        telegram_username: username,
        ...(tgUser?.language_code === 'am' ? { preferred_locale: 'am' } : {}),
      },
      { onConflict: 'id' }
    )
    if (profileError) return { profile: null, created: false, error: profileError.message }
    await clearSession(telegramId)
    const profile = await profileFor(telegramId)
    if (profile && roles.includes('teacher') && String(profile.role) !== 'owner') {
      await ensureTeacherRow(profile)
    }
    return { profile, created: isNewUser, error: null }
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

  /** Missing verify step ids in flow order (profile first, then documents). */
  function missingSteps(row: Rec | null, docs: Rec[]): string[] {
    if (!row) return ['name']
    const steps: string[] = []
    if (String(row.name ?? '').trim().length < 2) steps.push('name')
    if (!(Array.isArray(row.subjects) && row.subjects.length)) steps.push('subjects')
    if (!String(row.grades ?? '').trim()) steps.push('grades')
    if (!String(row.area ?? '').trim()) steps.push('area')
    if (!row.online && !row.in_person) steps.push('format')
    if (row.price_etb == null || !row.price_type) steps.push('price')
    if (String(row.bio ?? '').trim().length < 20) steps.push('bio')
    for (const d of DOC_STEPS) if (!docs.some((x) => x.doc_type === d)) steps.push(d)
    return steps
  }
  const existingOf = (row: Rec | null): Rec => row ? {
    name: row.name ?? '', subjects: row.subjects ?? [], grades: row.grades ?? '',
    area: row.area ?? '', price_etb: row.price_etb ?? '', price_type: row.price_type ?? '',
    bio: row.bio ?? '', online: Boolean(row.online), in_person: Boolean(row.in_person),
  } : {}

  async function sendStatus(chatId: number, telegramId: number, am: boolean) {
    const profile = await profileFor(telegramId)
    if (!profile) {
      await send(
        token,
        chatId,
        L(
          am,
          'No Abqi account is linked to this Telegram yet. Tap Register and choose Teacher (you can also add Student/Parent) — then send /verify.',
          'ከዚህ ቴሌግራም ጋር የተገናኘ የአብቂ መለያ የለም። ይመዝገቡ የሚለውን ይጫኑና መምህር ይምረጡ — ከዚያ /verify ይላኩ።'
        ),
        kbOf([[btn(L(am, '📝 Register', '📝 ይመዝገቡ'), 'm:register')]])
      )
      return
    }
    if (String(profile.role) === 'owner' && !(await teacherRow(String(profile.id)))) {
      await send(token, chatId, L(am, '👑 Owner account — teacher verification is not needed. Verify teachers in Admin → Teachers.', '👑 የባለቤት መለያ — የመምህር ማረጋገጫ አያስፈልግም።'))
      return
    }
    if (!hasRole(profile, 'teacher')) {
      await send(
        token,
        chatId,
        L(
          am,
          `Your roles: ${heldRolesText(am, profile)}. Add the Teacher role to get verified — your other roles stay.`,
          `ሚናዎችዎ: ${heldRolesText(am, profile)}። ለመረጋገጥ የመምህር ሚና ይጨምሩ — ሌሎች ሚናዎችዎ ይቆያሉ።`
        ),
        kbOf([
          [btn(L(am, '➕ Add Teacher role', '➕ የመምህር ሚና ጨምር'), 'role:add:teacher:verify')],
          [btn(L(am, '🔀 My roles (/roles)', '🔀 ሚናዎቼ (/roles)'), 'm:roles')],
        ])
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
    return currentLine(am, current, Array.isArray(current))
  }

  /** Current verify value: entered this session first, else saved profile. */
  function verifyCurrent(data: Rec, field: string): unknown {
    const existing = (data.existing as Rec | undefined) ?? {}
    return data[field] !== undefined && data[field] !== '' ? data[field] : existing[field]
  }
  function parseList(value: unknown): string[] {
    if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean)
    return String(value ?? '').split(',').map((v) => v.trim()).filter(Boolean)
  }

  async function promptStep(
    chatId: number,
    am: boolean,
    step: string,
    data: Rec,
    profileId: string,
    messageId?: number
  ) {
    const existing = (data.existing as Rec | undefined) ?? {}
    const typeHint = ''

    if (step === 'subjects' || step === 'grades') {
      const isSubjects = step === 'subjects'
      const items = isSubjects ? SUBJECTS : GRADES
      const draftKey = isSubjects ? 'subjectsDraft' : 'gradesDraft'
      const pageKey = isSubjects ? 'subjectsPage' : 'gradesPage'
      if (!Array.isArray(data[draftKey])) {
        data[draftKey] = parseList(data[step] !== undefined ? data[step] : existing[step])
      }
      const selected = data[draftKey] as string[]
      const page = Number(data[pageKey] ?? 0)
      const text = isSubjects
        ? L(am, `📚 Subjects? (${selected.length} picked)`,
            `📚 ትምህርቶች? (${selected.length} ተመርጠዋል)`)
        : L(am, `🎓 Grades? (${selected.length} picked)`,
            `🎓 ክፍሎች? (${selected.length} ተመርጠዋል)`)
      await editOrSend(chatId, messageId, text, kbOf([
        ...pickerRows(am, items, selected, page, isSubjects ? 'vs' : 'vg'),
        ...navRows(am),
      ]))
      return
    }

    if (step === 'area') {
      const rows: Rec[][] = []
      for (let i = 0; i < PRESET_AREAS.length; i += 2) {
        rows.push(PRESET_AREAS.slice(i, i + 2).map((a, j) => btn(`📍 ${a}`, `va:${i + j}`)))
      }
      rows.push([btn(L(am, '✏️ Other / custom address', '✏️ ሌላ / የራስዎ አድራሻ'), 'va:custom')])
      await send(token, chatId,
        L(am, '📍 Area?', '📍 አካባቢ?') +
        currentLine(am, (data.custom as Rec | undefined)?.subCity
          ? `${(data.custom as Rec).subCity}, ${(data.custom as Rec).city}` : verifyCurrent(data, 'area')),
        kbOf([...rows, ...navRows(am)]))
      return
    }

    if (step === 'format') {
      const cur = data.online !== undefined || data.in_person !== undefined
        ? (data.online && data.in_person ? 'both' : data.online ? 'online' : 'in-person')
        : existing.online || existing.in_person
          ? (existing.online && existing.in_person ? 'both' : existing.online ? 'online' : 'in-person') : ''
      await send(token, chatId,
        L(am, '💻 Online or in person?', '💻 በመስመር ላይ ወይስ በአካል?') + currentLine(am, cur),
        kbOf([
          [btn('💻 Online', 'vf:online'), btn(L(am, '📍 In person', '📍 በአካል'), 'vf:in-person'), btn(L(am, 'Both', 'ሁለቱም'), 'vf:both')],
          ...navRows(am),
        ]))
      return
    }

    if (step === 'price_type') {
      await send(token, chatId,
        L(am, '💰 Price per…?', '💰 ዋጋ በ…?') + currentLine(am, verifyCurrent(data, 'price_type')),
        kbOf([
          PRICE_TYPES.map((t) => btn(t, `vpt:${t}`)),
          ...navRows(am),
        ]))
      return
    }

    const prompts: Record<string, string> = {
      name: L(am, '👋 Full name?', '👋 ሙሉ ስም?') + currentLine(am, verifyCurrent(data, 'name')) + typeHint,
      custom_city: L(am, '🏙 City?', '🏙 ከተማ?') + currentLine(am, (data.custom as Rec | undefined)?.city) + typeHint,
      custom_sub_city: L(am, '📍 Sub-city? (only this + city shown publicly)', '📍 ክፍለ ከተማ? (ይህና ከተማ ብቻ ይታያሉ)') + currentLine(am, (data.custom as Rec | undefined)?.subCity) + typeHint,
      custom_kebele: L(am, '🏠 Kebele? (optional, private)', '🏠 ቀበሌ? (አማራጭ፣ የግል)') + currentLine(am, (data.custom as Rec | undefined)?.kebele) + typeHint,
      custom_landmark: L(am, '🗺 Landmark? (optional)', '🗺 ምልክት? (አማራጭ)') + currentLine(am, (data.custom as Rec | undefined)?.landmark) + typeHint,
      price: L(am, '💰 Price in ETB? (e.g. 350)', '💰 ዋጋ በብር? (ለምሳሌ 350)') + currentLine(am, verifyCurrent(data, 'price_etb')) + typeHint,
      bio: L(am, '✍️ Short bio? (20+ characters)', '✍️ አጭር መግለጫ? (20+ ፊደላት)') + currentLine(am, verifyCurrent(data, 'bio')) + typeHint,
    }
    if (prompts[step]) {
      await send(token, chatId, prompts[step], kbOf(navRows(am)))
      return
    }
    if ((DOC_STEPS as readonly string[]).includes(step)) {
      const docs = await ownDocuments(profileId)
      const has = docs.some((d) => d.doc_type === step)
      const index = DOC_STEPS.indexOf(step as (typeof DOC_STEPS)[number]) + 1
      const caption = L(
        am,
        `${index}/4 📸 Send: ${DOC_LABELS[step].en}\n🔒 Private — admin only.${has ? ' ✅ Already have it — Keep/Skip, or send new.' : ''}`,
        `${index}/4 📸 ይላኩ: ${DOC_LABELS[step].am}\n🔒 የግል — ለአስተዳዳሪ ብቻ።${has ? ' ✅ አለ — Keep/Skip፣ ወይም አዲስ ይላኩ።' : ''}`
      )
      const sentPhoto = DOC_PROMPT_IMAGES[step]
        ? await sendPromptPhoto(token, chatId, DOC_PROMPT_IMAGES[step], caption, kbOf(navRows(am)))
        : false
      if (!sentPhoto) await send(token, chatId, caption, kbOf(navRows(am)))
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
          'First register here in the bot and choose Teacher (you can also add Student/Parent), then send /verify.',
          'መጀመሪያ እዚህ በቦቱ ይመዝገቡና መምህር ይምረጡ፣ ከዚያ /verify ይላኩ።'
        ),
        kbOf([[btn(L(am, '📝 Register', '📝 ይመዝገቡ'), 'm:register')]])
      )
      return
    }
    if (profile.is_disabled) {
      await send(token, chatId, L(am, 'This account is disabled. Help: 0995270894', 'ይህ መለያ ታግዷል። እገዛ: 0995270894'))
      return
    }
    if (String(profile.role) === 'owner' && !(await teacherRow(String(profile.id)))) {
      await send(token, chatId, L(am, '👑 Owner account — teacher verification is not needed. Verify teachers in Admin → Teachers.', '👑 የባለቤት መለያ — የመምህር ማረጋገጫ አያስፈልግም። መምህራንን በAdmin → Teachers ያረጋግጡ።'))
      return
    }
    if (!hasRole(profile, 'teacher')) {
      await send(
        token,
        chatId,
        L(
          am,
          `Your roles: ${heldRolesText(am, profile)}. Tap Add Teacher role and verification starts right away — your other roles stay.`,
          `ሚናዎችዎ: ${heldRolesText(am, profile)}። የመምህር ሚና ጨምር ይጫኑ፣ ማረጋገጫ ወዲያውኑ ይጀምራል — ሌሎች ሚናዎችዎ ይቆያሉ።`
        ),
        kbOf([
          [btn(L(am, '➕ Add Teacher role', '➕ የመምህር ሚና ጨምር'), 'role:add:teacher:verify')],
          [btn(L(am, '🔀 My roles (/roles)', '🔀 ሚናዎቼ (/roles)'), 'm:roles')],
        ])
      )
      return
    }
    await ensureTeacherRow(profile)
    const row = await teacherRow(String(profile.id))
    const status = row ? String(row.verification_status ?? 'missing') : 'missing'
    if (status === 'verified') {
      await send(token, chatId, L(am, '✅ You are already verified on Abqi.', '✅ አስቀድመው በአብቂ ተረጋግጠዋል።'), appButtons('/ads', am, true, false))
      return
    }
    const docs = await ownDocuments(String(profile.id))
    const missing = missingSteps(row, docs)
    if (!missing.length) {
      if (status === 'pending') {
        await clearSession(telegramId)
        await send(token, chatId, L(am, '⏳ Submitted — waiting for admin. /status to check.', '⏳ ተልኳል — አስተዳዳሪ እየጠበቀ ነው። /status ይላኩ።'))
        return
      }
      await finishVerify(chatId, telegramId, String(profile.id), am, {})
      return
    }
    const existingSession = await loadSession(telegramId)
    if (existingSession && !existingSession.expired && (!existingSession.flow || existingSession.flow === 'verify')) {
      const sessionData: Rec = { ...((existingSession.data as Rec) ?? {}), existing: existingOf(row) }
      await saveSession(telegramId, String(profile.id), missing[0], sessionData)
      await promptStep(chatId, am, missing[0], sessionData, String(profile.id))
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
    await saveSession(telegramId, String(profile.id), missing[0], data)
    await send(
      token,
      chatId,
      L(
        am,
        '✅ Teacher check — quick! Profile, then 4 documents. 🔒 Private, admin approves.',
        '✅ የመምህር ማረጋገጫ — ፈጣን! መገለጫ፣ ከዚያ 4 ሰነዶች። 🔒 የግል፣ አስተዳዳሪ ያጸድቃል።'
      )
    )
    await promptStep(chatId, am, missing[0], data, String(profile.id))
  }

  async function saveProfileFromSession(profileId: string, data: Rec): Promise<string | null> {
    if (!admin) return 'unavailable'
    const existingRow = await teacherRow(profileId)
    const rawCustom = data.custom as Rec | undefined
    const custom = rawCustom && String(rawCustom.city ?? '').trim() && String(rawCustom.subCity ?? '').trim()
      ? rawCustom : undefined
    const area = custom
      ? `${String(custom.subCity)}, ${String(custom.city)}`
      : String(data.area ?? '')
    const payload: Rec = {
      id: profileId,
      user_id: profileId,
      // Skipped fields keep the saved value — never wipe a profile by skipping.
      name: String(data.name ?? '').trim() || String(existingRow?.name ?? ''),
      subjects: Array.isArray(data.subjects) && data.subjects.length ? data.subjects : (existingRow?.subjects ?? []),
      grades: String(data.grades ?? '').trim() || String(existingRow?.grades ?? ''),
      price_etb: data.price_etb !== undefined && data.price_etb !== '' ? Number(data.price_etb) : Number(existingRow?.price_etb ?? 0),
      price_type: String(data.price_type ?? '').trim() || String(existingRow?.price_type ?? 'lesson'),
      area: area.trim() || String(existingRow?.area ?? ''),
      online: data.online !== undefined || data.in_person !== undefined ? Boolean(data.online) : Boolean(existingRow?.online),
      in_person: data.online !== undefined || data.in_person !== undefined ? Boolean(data.in_person) : Boolean(existingRow?.in_person),
      bio: String(data.bio ?? '').trim() || String(existingRow?.bio ?? ''),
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
    } else if (String(data.area ?? '').trim()) {
      await admin.from('teacher_private_addresses').delete().eq('user_id', profileId)
    }
    return null
  }

  async function finishVerify(chatId: number, telegramId: number, profileId: string, am: boolean, data: Rec = {}) {
    if (!admin) return
    // Save any profile fields collected in this session first (bio etc.),
    // so completion is judged on the database, never re-asked.
    if (Object.keys(data).some((k) => k !== 'existing')) {
      await saveProfileFromSession(profileId, data)
    }
    const row = await teacherRow(profileId)
    const docs = await ownDocuments(profileId)
    const missing = missingSteps(row, docs)
    if (missing.length) {
      // Resume ONLY the first missing step; uploaded docs / saved bio
      // are never asked again.
      const sessionData: Rec = { ...data, existing: existingOf(row) }
      delete sessionData.subjectsDraft
      delete sessionData.gradesDraft
      await saveSession(telegramId, profileId, missing[0], sessionData)
      await promptStep(chatId, am, missing[0], sessionData, profileId)
      return
    }
    const { data: submitData, error } = await admin.rpc('submit_teacher_verification_bot', {
      p_teacher_id: profileId,
    })
    if (error) {
      // Everything is complete but submit failed: stop, do not loop.
      await clearSession(telegramId)
      await send(token, chatId, L(am,
        '🎉 All documents received! Admin will review — send /status to check.',
        '🎉 ሁሉም ሰነዶች ደርሰዋል! አስተዳዳሪ ይገመግማል — /status ይላኩ።'),
        appButtons('/', am, true, false))
      return
    }
    await clearSession(telegramId)
    const result = (submitData as Rec | null) ?? {}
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
    const docs = await ownDocuments(profileId)
    const next = DOC_STEPS.find((d) => !docs.some((x) => x.doc_type === d))
    if (!next) {
      await finishVerify(chatId, telegramId, profileId, am, data)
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
    const skipText = text.toLowerCase() === 'skip'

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
        if (skipText) { delete data.name; return next('subjects') }
        const value = keep ? String(verifyCurrent(data, 'name') ?? '') : text
        if (value.trim().length < 2 || value.length > 80) {
          return invalid('Enter your full name (at least 2 characters), or tap Skip.', 'ሙሉ ስምዎን ያስገቡ፣ ወይም Skip ይጫኑ።')
        }
        data.name = value.trim()
        return next('subjects')
      }
      case 'subjects': {
        if (skipText) { data.subjects = parseList(existing.subjects); data.subjectsDraft = data.subjects; return next('grades') }
        const value = keep
          ? parseList(data.subjectsDraft ?? verifyCurrent(data, 'subjects'))
          : text.split(',').map((s) => s.trim()).filter(Boolean)
        if (!value.length || value.length > SUBJECTS.length || value.some((s: string) => s.length > 60)) {
          return invalid('Tap subjects to select them, then Done — or type them separated by commas.', 'ትምህርቶችን ይጫኑ፣ ከዚያ Done ይጫኑ።')
        }
        data.subjects = value
        data.subjectsDraft = value
        return next('grades')
      }
      case 'grades': {
        if (skipText) { data.grades = String(existing.grades ?? ''); data.gradesDraft = parseList(data.grades); return next('area') }
        const value = keep
          ? parseList(data.gradesDraft ?? verifyCurrent(data, 'grades')).join(', ')
          : text
        if (!value.trim() || value.length > 200) {
          return invalid('Tap grades to select them, then Done — or type them, e.g. Grade 9, Grade 10.', 'ክፍሎችን ይጫኑ፣ ከዚያ Done ይጫኑ።')
        }
        data.grades = value.trim()
        data.gradesDraft = parseList(value)
        return next('area')
      }
      case 'area': {
        if (skipText) { delete data.area; delete data.custom; return next('format') }
        if (keep && String(verifyCurrent(data, 'area') ?? '').trim()) {
          if (!data.custom) data.area = String(verifyCurrent(data, 'area'))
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
        if (skipText || keep) return next('custom_sub_city')
        if (text.length < 2 || text.length > 60) {
          return invalid('Enter your city (e.g. Hawassa).', 'ከተማዎን ያስገቡ።')
        }
        data.custom = { ...((data.custom as Rec) ?? {}), city: text }
        return next('custom_sub_city')
      }
      case 'custom_sub_city': {
        if (skipText || keep) return next('custom_kebele')
        if (text.length < 2 || text.length > 60) {
          return invalid('Enter your sub-city / area.', 'ክፍለ ከተማዎን ያስገቡ።')
        }
        data.custom = { ...((data.custom as Rec) ?? {}), subCity: text }
        return next('custom_kebele')
      }
      case 'custom_kebele': {
        if (!keep && !skipText && text.length > 40) return invalid('Kebele is too long.', 'ቀበሌው በጣም ረጅም ነው።')
        data.custom = { ...((data.custom as Rec) ?? {}), kebele: keep || skipText ? String((data.custom as Rec | undefined)?.kebele ?? '') : text }
        return next('custom_landmark')
      }
      case 'custom_landmark': {
        if (!keep && !skipText && text.length > 120) return invalid('Landmark is too long.', 'ምልክቱ በጣም ረጅም ነው።')
        data.custom = { ...((data.custom as Rec) ?? {}), landmark: keep || skipText ? String((data.custom as Rec | undefined)?.landmark ?? '') : text }
        return next('format')
      }
      case 'format': {
        if (skipText) { delete data.online; delete data.in_person; return next('price') }
        if (keep) {
          if (data.online === undefined && data.in_person === undefined) {
            data.online = Boolean(existing.online); data.in_person = Boolean(existing.in_person)
          }
          if (!data.online && !data.in_person) data.online = true
          return next('price')
        }
        const value = text.toLowerCase()
        if (!['online', 'in-person', 'in person', 'both'].includes(value)) {
          return invalid('Reply: online, in-person, or both.', 'online፣ in-person ወይም both ይላኩ።')
        }
        data.online = value === 'online' || value === 'both'
        data.in_person = value !== 'online'
        return next('price')
      }
      case 'price': {
        if (skipText) { delete data.price_etb; return next('price_type') }
        const value = keep ? Number(verifyCurrent(data, 'price_etb')) : Number(text.replace(/[^\d.]/g, ''))
        if (!Number.isFinite(value) || value < 0 || value > 1000000) {
          return invalid('Send your price in ETB as a number, e.g. 350.', 'ዋጋዎን በቁጥር ይላኩ።')
        }
        data.price_etb = Math.round(value)
        return next('price_type')
      }
      case 'price_type': {
        if (skipText) { delete data.price_type; return next('bio') }
        const value = keep ? String(verifyCurrent(data, 'price_type') ?? '') : text.toLowerCase().replace(/^per\s+/, '')
        if (!PRICE_TYPES.includes(value)) {
          return invalid('Reply: hour, lesson, week, month, or course.', 'hour፣ lesson፣ week፣ month ወይም course ይላኩ።')
        }
        data.price_type = value
        return next('bio')
      }
      case 'bio': {
        const value = skipText ? '' : keep ? String(verifyCurrent(data, 'bio') ?? '') : text
        if (!skipText && (value.trim().length < 20 || value.length > 1000)) {
          return invalid('Write a short bio (at least 20 characters), or tap Skip.', 'አጭር መግለጫ ይጻፉ (ቢያንስ 20 ፊደላት)፣ ወይም Skip ይጫኑ።')
        }
        if (skipText) delete data.bio
        else data.bio = value.trim()
        const saveError = await saveProfileFromSession(profileId, data)
        if (saveError) {
          await send(token, chatId, L(am, 'Saving your profile failed. Tap Edit and send your bio again, or Cancel.', 'መገለጫዎን ማስቀመጥ አልተሳካም። እንደገና ይሞክሩ።'), kbOf(navRows(am)))
          return
        }
        const docsNow = await ownDocuments(profileId)
        const nextDoc = DOC_STEPS.find((d) => !docsNow.some((x) => x.doc_type === d))
        if (!nextDoc) {
          await finishVerify(chatId, telegramId, profileId, am, data)
          return
        }
        await send(token, chatId, L(am, '✅ Profile saved. Documents next 🔒', '✅ መገለጫ ተቀምጧል። ሰነዶች 🔒'))
        return next(nextDoc)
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
    // Separate portals: menu shows ONLY the active role's portal.
    // Other held roles = one "Switch portal" button each (/roles).
    const active = profile ? String(profile.role) : ''
    const portal = active === 'teacher'
      ? { emoji: '👩‍🏫', label: L(am, 'Teacher Portal', 'የመምህር ፖርታል') }
      : active === 'parent'
        ? { emoji: '👨‍👩‍👧', label: L(am, 'Parent Portal', 'የወላጅ ፖርታል') }
        : active === 'admin' || active === 'owner'
          ? { emoji: '🛡️', label: L(am, 'Admin Portal', 'የአስተዳዳሪ ፖርታል') }
          : { emoji: '🎒', label: L(am, 'Student Portal', 'የተማሪ ፖርታል') }
    const rows: Rec[][] = []
    if (!profile) {
      rows.push([cb(L(am, '👩‍🏫 Teachers', '👩‍🏫 መምህራን'), 'm:teachers:0'), cb(L(am, '📣 Course ads', '📣 ማስታወቂያዎች'), 'm:ads:0')])
      rows.push([cb(L(am, '📝 Register (Teacher/Student/Parent)', '📝 ይመዝገቡ (መምህር/ተማሪ/ወላጅ)'), 'm:register')])
    } else if (active === 'teacher') {
      rows.push([cb(L(am, '📥 Requests', '📥 ጥያቄዎች'), 'm:requests'), cb(L(am, '➕ Post ad', '➕ ማስታወቂያ ለጥፍ'), 'm:postad')])
      rows.push([cb(L(am, '🪪 My ads', '🪪 ማስታወቂያዎቼ'), 'm:myads'), cb('✅ /verify · /status', 'verify_start')])
      rows.push([cb(L(am, '📚 My bookings', '📚 ቦታ ማስያዞቼ'), 'm:bookings'), cb(L(am, '🎓 My lessons', '🎓 ትምህርቶቼ'), 'm:lessons')])
      rows.push([cb(L(am, '📍 Attendance', '📍 መገኘት'), 'm:attendance')])
    } else if (active === 'parent') {
      rows.push([cb(L(am, '👧 My children', '👧 ልጆቼ'), 'm:children'), cb(L(am, '👩‍🏫 Teachers', '👩‍🏫 መምህራን'), 'm:teachers:0')])
      rows.push([cb(L(am, '📣 Course ads', '📣 ማስታወቂያዎች'), 'm:ads:0'), cb(L(am, '📚 Bookings', '📚 ቦታ ማስያዞች'), 'm:bookings')])
      rows.push([cb(L(am, '🎓 Lessons', '🎓 ትምህርቶች'), 'm:lessons'), cb(L(am, '📍 Attendance', '📍 መገኘት'), 'm:attendance')])
    } else if (active === 'admin' || active === 'owner') {
      rows.push([cb(L(am, '💳 Admin payments', '💳 ክፍያዎች'), 'm:adminpay'), cb(L(am, '🪪 Verify teachers', '🪪 መምህራን አረጋግጥ'), 'm:adminteachers')])
      rows.push([cb(L(am, '📢 Announcement', '📢 ማስታወቂያ'), 'm:announce'), cb(L(am, '📣 Course ads', '📣 ማስታወቂያዎች'), 'm:ads:0')])
      rows.push([cb(L(am, '👩‍🏫 Teachers', '👩‍🏫 መምህራን'), 'm:teachers:0'), cb(L(am, '🎓 Lessons', '🎓 ትምህርቶች'), 'm:lessons')])
    } else {
      rows.push([cb(L(am, '👩‍🏫 Find teachers', '👩‍🏫 መምህራን ፈልግ'), 'm:teachers:0'), cb(L(am, '📣 Course ads', '📣 ማስታወቂያዎች'), 'm:ads:0')])
      rows.push([cb(L(am, '📚 My bookings', '📚 ቦታ ማስያዞቼ'), 'm:bookings'), cb(L(am, '🎓 My lessons', '🎓 ትምህርቶቼ'), 'm:lessons')])
      rows.push([cb(L(am, '📍 Attendance', '📍 መገኘት'), 'm:attendance'), cb(L(am, '✅ Become a teacher', '✅ መምህር ሁን'), 'verify_start')])
    }
    if (profile) {
      rows.push([cb(L(am, '👤 Profile', '👤 መገለጫ'), 'm:profile'), cb(L(am, '🎨 Profile image', '🎨 የመገለጫ ምስል'), 'm:avatar')])
      const others = heldRoles(profile).filter((r) => r !== active && r !== 'owner')
      if (others.length) {
        rows.push(others.map((r) =>
          cb(`🔀 ${roleLabel(am, r)}`, `role:switch:${r}`)))
      }
      rows.push([cb(L(am, '🔀 Portals / roles (/roles)', '🔀 ፖርታሎች / ሚናዎች (/roles)'), 'm:roles')])
    }
    rows.push([
      cb(am ? '🇬🇧 English' : '🇪🇹 አማርኛ', am ? 'lang:en' : 'lang:am'),
      { text: L(am, '🌐 Open Mini App', '🌐 ሚኒ አፕ ክፈት'), web_app: { url: SITE } },
    ])
    const who = profile
      ? L(am, `Hello ${esc(profile.name)}`, `ሰላም ${esc(profile.name)}`)
      : L(am, 'Browse teachers and ads here. Register to book.', 'መምህራንና ማስታወቂያዎችን እዚህ ይመልከቱ። ለመያዝ ይመዝገቡ።')
    const menuCaption = `${portal.emoji} ${portal.label}\n${who}\n${L(am, 'Choose:', 'ይምረጡ:')}`
    if (!(await sendPromptPhoto(token, chatId, FLOW_IMAGES.welcome, menuCaption, kb(rows)))) {
      await send(token, chatId, menuCaption, kb(rows))
    }
  }

  /** Auto-assign a default avatar if none; returns true if newly assigned. */
  async function ensureDefaultAvatar(profile: Rec): Promise<boolean> {
    if (!admin || profile.avatar_url) return false
    const url = defaultAvatarFor(String(profile.id))
    const { error } = await admin.from('profiles').update({ avatar_url: url }).eq('id', profile.id)
    if (!error) profile.avatar_url = url
    return !error
  }

  async function showAvatarPicker(chatId: number, telegramId: number, am: boolean) {
    const profile = await profileFor(telegramId)
    if (!profile) { await showRegisterPicker(chatId, am, []); return }
    await ensureDefaultAvatar(profile)
    const rows: Rec[][] = []
    for (let i = 0; i < 12; i += 4) {
      rows.push([0, 1, 2, 3].map((j) =>
        cb(`${profile.avatar_url === avatarUrl(i + j) ? '✅ ' : ''}${i + j + 1}`, `avatar:${i + j}`)))
    }
    rows.push([cb(L(am, '⬅ Menu', '⬅ ሜኑ'), 'm:menu')])
    const caption = L(am, '🎨 Choose your profile image (number from the picture):', '🎨 የመገለጫ ምስልዎን ይምረጡ:')
    if (!(await sendPromptPhoto(token, chatId, AVATAR_GRID, caption, kb(rows)))) {
      await send(token, chatId, caption, kb(rows))
    }
  }

  /**
   * /register with no account: Teacher/Student/Parent toggle multi-select
   * + Done. Selection order rides in the callback data (first chosen =
   * primary role), so no session row is needed before the account exists
   * (telegram_bot_sessions.profile_id is NOT NULL).
   */
  async function showRegisterPicker(
    chatId: number, am: boolean, selected: string[], messageId?: number
  ) {
    const chosen = [...new Set(selected)].filter((r) => SELF_ROLES.includes(r))
    const csv = chosen.join(',') || '-'
    const rows: Rec[][] = SELF_ROLES.map((role) => {
      const next = chosen.includes(role)
        ? chosen.filter((r) => r !== role)
        : [...chosen, role]
      return [cb(
        `${chosen.includes(role) ? '✅' : '⬜'} ${roleLabel(am, role)}`,
        `reg:tgl:${next.join(',') || '-'}`
      )]
    })
    rows.push([
      cb(L(am, `✔ Done (${chosen.length})`, `✔ ጨርሻለሁ (${chosen.length})`), `reg:done:${csv}`),
      cb(L(am, '❌ Cancel', '❌ ሰርዝ'), 'm:menu'),
    ])
    const text = L(
      am,
      `📝 Register on Abqi
Choose your role(s) — you can pick more than one, e.g. Teacher + Student. Tap to select, then Done. The first role you choose is your main role (⭐); you can add or switch roles later with /roles.\nSelected: ${chosen.map((r) => roleLabel(am, r)).join(' · ') || 'none yet'}`,
      `📝 በአብቂ ይመዝገቡ\nሚናዎን ይምረጡ — ከአንድ በላይ መምረጥ ይችላሉ፣ ለምሳሌ መምህር + ተማሪ። ለመምረጥ ይጫኑ፣ ከዚያ ጨርሻለሁ። መጀመሪያ የመረጡት ዋና ሚናዎ ነው (⭐)፤ በኋላ በ/roles መጨመር ወይም መቀየር ይችላሉ።\nየተመረጡ: ${chosen.map((r) => roleLabel(am, r)).join(' · ') || 'ምንም የለም'}`
    )
    await editOrSend(chatId, messageId, text, kb(rows))
  }

  /**
   * Held roles + Add missing self roles. /roles also gets Switch active
   * role buttons (owner: fixed, no switch). /register on an existing
   * account is the same screen without switch buttons.
   */
  async function showRoles(
    chatId: number, telegramId: number, am: boolean, withSwitch: boolean
  ) {
    const profile = await profileFor(telegramId)
    if (!profile) { await showRegisterPicker(chatId, am, []); return }
    const held = heldRoles(profile)
    const isOwner = String(profile.role) === 'owner'
    const rows: Rec[][] = []
    for (const role of SELF_ROLES) {
      if (!held.includes(role) && !isOwner) {
        rows.push([cb(
          L(am, `➕ Add ${roleLabel(am, role)}`, `➕ ${roleLabel(am, role)} ጨምር`),
          `role:add:${role}:${withSwitch ? 'roles' : 'register'}`
        )])
      }
    }
    if (withSwitch && !isOwner) {
      for (const role of held) {
        if (role !== String(profile.role)) {
          rows.push([cb(
            L(am, `🔀 Switch active role to ${roleLabel(am, role)}`, `🔀 ዋና ሚናን ወደ ${roleLabel(am, role)} ቀይር`),
            `role:switch:${role}`
          )])
        }
      }
    }
    if (!withSwitch) {
      rows.push([cb(L(am, '🔀 My roles (/roles)', '🔀 ሚናዎቼ (/roles)'), 'm:roles')])
    }
    rows.push([cb('⬅ Menu', 'm:menu')])
    const note = isOwner
      ? L(am, '\n👑 Owner is one fixed account — it holds every role and cannot switch away.', '\n👑 ባለቤት አንድ ቋሚ መለያ ነው — ሁሉንም ሚና ይይዛል፣ መቀየር አይችልም።')
      : L(am, '\n⭐ = main (active) role. Adding a role keeps your other roles.', '\n⭐ = ዋና ሚና። ሚና መጨመር ሌሎች ሚናዎችዎን ይቆያል።')
    await send(
      token, chatId,
      `${L(am, '🔀 Your Abqi roles', '🔀 የአብቂ ሚናዎችዎ')}\n${heldRolesText(am, profile)}${note}`,
      kb(rows)
    )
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
    const text = `👩‍🏫 ${esc(t.name)} ✅\n⭐${Number(t.rating ?? 0).toFixed(1)} (${t.reviews ?? 0} reviews)\n📚 ${shortList(t.subjects)}\n🎒 ${shortList(t.grades)}\n💰 ${money(t.price_etb, t.price_type)}\n📍 ${esc(t.area)}${t.online ? ' · Online' : ''}${t.in_person ? ' · In person' : ''}\n\n${esc(t.bio)}`
    const markup = kb([
      [cb(L(am, '📅 Book this teacher', '📅 ይህን መምህር ያዝ'), `book:t:${teacherId}`)],
      [cb('⬅ Teachers', 'm:teachers:0'), cb('Menu', 'm:menu')],
    ])
    const avatarPhoto = p?.avatar_url || defaultAvatarFor(teacherId)
    if (avatarPhoto) {
      const r = await tg(token, 'sendPhoto', { chat_id: chatId, photo: avatarPhoto.startsWith('/') ? SITE + avatarPhoto : avatarPhoto, caption: text.slice(0, 1024), reply_markup: markup })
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
    const img = (Array.isArray(a.image_urls) && a.image_urls[0]) || bannerForSubjectBot(a.subject)
    if (img) {
      const r = await tg(token, 'sendPhoto', { chat_id: chatId, photo: String(img).startsWith('/') ? SITE + img : img, caption: text.slice(0, 1024), reply_markup: markup })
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
    if (!b || ![b.parent_id, b.teacher_id].includes(profile.id) && !isStaff(profile)) {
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
      await send(token, chatId, L(am, 'Register first (choose Student or Parent — you can add Teacher too), then book here.', 'መጀመሪያ ይመዝገቡ (ተማሪ ወይም ወላጅ ይምረጡ)፣ ከዚያ እዚህ ይያዙ።'),
        kb([[cb(L(am, '📝 Register', '📝 ይመዝገቡ'), 'm:register')]]))
      return
    }
    if (!hasRole(profile, 'learner', 'parent')) {
      await send(token, chatId,
        L(am, `Booking needs the Student or Parent role. Your roles: ${heldRolesText(am, profile)}. Add one and booking continues:`,
          `ለቦታ ማስያዝ የተማሪ ወይም የወላጅ ሚና ያስፈልጋል። ሚናዎችዎ: ${heldRolesText(am, profile)}። አንዱን ይጨምሩ:`),
        kb([
          [cb(L(am, '➕ Add Student role', '➕ የተማሪ ሚና ጨምር'), `role:add:learner:book${kind}:${id}`)],
          [cb(L(am, '➕ Add Parent role', '➕ የወላጅ ሚና ጨምር'), `role:add:parent:book${kind}:${id}`)],
          [cb('⬅ Menu', 'm:menu')],
        ]))
      return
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
    const data: Rec = { teacherId, adId, teacherName, unit, type, subject, subjects: t.subjects ?? [], area: t.area ?? '', teacherArea: t.area ?? '', online: !!t.online, inPerson: !!t.in_person }
    if (subject) {
      await saveFlow(telegramId, String(profile.id), 'book', 'child_or_date', data)
      await bookingNext(chatId, telegramId, am, data, profile)
    } else {
      await saveFlow(telegramId, String(profile.id), 'book', 'subject', data)
      await promptBookStep(chatId, telegramId, am, 'subject', data, profile)
    }
  }

  async function bookingNext(chatId: number, telegramId: number, am: boolean, data: Rec, profile: Rec) {
    if (!admin) return
    if (needsChild(profile) && !data.childId) {
      const { data: kids } = await admin.from('children').select('id,name,grade').eq('parent_id', profile.id)
      const list = (kids as Rec[] | null) ?? []
      if (!list.length) {
        await saveFlow(telegramId, String(profile.id), 'book', 'child_name', data)
        await promptBookStep(chatId, telegramId, am, 'child_name', data, profile)
        return
      }
      await saveFlow(telegramId, String(profile.id), 'book', 'child', data)
      await promptBookStep(chatId, telegramId, am, 'child', data, profile)
      return
    }
    await saveFlow(telegramId, String(profile.id), 'book', 'date', data)
    await promptBookStep(chatId, telegramId, am, 'date', data, profile)
  }

  async function bookingConfirmPrompt(chatId: number, telegramId: number, am: boolean, data: Rec, profile: Rec) {
    await saveFlow(telegramId, String(profile.id), 'book', 'confirm', data)
    await promptBookStep(chatId, telegramId, am, 'confirm', data, profile)
  }

  async function handleBookMessage(chatId: number, telegramId: number, am: boolean, session: Rec, text: string) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const step = String(session.step)
    const bad = async (msg: string) => { await send(token, chatId, msg, kbOf(navRows(am))) }
    if (step === 'subject') {
      if (text.length < 2) return bad('Type a subject.')
      data.subject = text
      return bookingNext(chatId, telegramId, am, data, profile)
    }
    if (step === 'child_name') {
      if (text.length < 2) return bad('Type child name.')
      data.childNameNew = text
      await saveFlow(telegramId, String(profile.id), 'book', 'child_grade', data)
      await promptBookStep(chatId, telegramId, am, 'child_grade', data, profile); return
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
      await promptBookStep(chatId, telegramId, am, 'time', data, profile); return
    }
    if (step === 'time') {
      if (!/^([01]\d|2[0-3]):[0-5]\d(-([01]\d|2[0-3]):[0-5]\d)?$/.test(text)) return bad('Time must be HH:MM or HH:MM-HH:MM.')
      data.time = text
      await saveFlow(telegramId, String(profile.id), 'book', 'format', data)
      await promptBookStep(chatId, telegramId, am, 'format', data, profile); return
    }
    if (step === 'area') {
      if (text.length < 3) return bad('Type your area / custom address.')
      data.area = text
      await saveFlow(telegramId, String(profile.id), 'book', 'quantity', data)
      await promptBookStep(chatId, telegramId, am, 'quantity', data, profile); return
    }
    if (step === 'quantity') {
      const q = Number(text)
      if (!Number.isFinite(q) || q <= 0 || q > 100 || (data.type !== 'hour' && q !== Math.floor(q))) return bad('Send a valid quantity number.')
      data.quantity = q
      await saveFlow(telegramId, String(profile.id), 'book', 'note', data)
      await promptBookStep(chatId, telegramId, am, 'note', data, profile); return
    }
    if (step === 'note') {
      data.note = text === '-' ? '' : text.slice(0, 300)
      return bookingConfirmPrompt(chatId, telegramId, am, data, profile)
    }
    await promptBookStep(chatId, telegramId, am, step, data, profile)
  }
  const quantityPrompt = (am: boolean, data: Rec) =>
    L(am, `How many ${data.type}s? (${money(data.unit, data.type)} each) Send a number:`, `ስንት ${data.type}? ቁጥር ይላኩ:`)

  async function handleFlowMessage(chatId: number, telegramId: number, am: boolean, session: Rec, message: Rec) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const flow = String(session.flow), step = String(session.step)
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const text = typeof message.text === 'string' ? message.text.trim() : ''
    if (text.toLowerCase() === 'skip' || text === '-') {
      return advanceFlow(chatId, telegramId, am, session, text === '-' ? 'keep' : 'skip')
    }
    if (flow === 'book') return handleBookMessage(chatId, telegramId, am, session, text)
    if (flow === 'pay' && step === 'reference') {
      const { error } = await admin.rpc('bot_submit_payment', {
        p_actor: profile.id, p_booking: data.bookingId, p_method: data.method, p_reference: text,
      })
      if (error) { await send(token, chatId, `⚠️ ${error.message}`); await promptSimpleStep(chatId, telegramId, am, 'pay', 'reference', data, profile); return }
      await clearSession(telegramId)
      await send(token, chatId, L(am, '✅ Payment reference sent. Admin checks it by hand — you will get a message when approved.', '✅ የክፍያ ማጣቀሻ ተልኳል። አስተዳዳሪው በእጅ ይፈትሻል።'),
        kb([[cb('📚 My bookings', 'm:bookings')], [cb('Menu', 'm:menu')]]))
      return
    }
    if (flow === 'attendance' && step === 'code') {
      const { error } = await admin.rpc('bot_check_in', { p_actor: profile.id, p_code: text })
      if (error) { await send(token, chatId, `⚠️ ${error.message}`); await promptSimpleStep(chatId, telegramId, am, 'attendance', 'code', data, profile); return }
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
        await promptSimpleStep(chatId, telegramId, am, 'child', 'grade', data, profile); return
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
        if (hasRole(profile, 'teacher')) await admin.from('teachers').update({ name: text.slice(0, 80) }).eq('user_id', profile.id)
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
        link_path: '/', status: 'pending',
      })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Announcement queued for @abqiet group.', '✅ ማስታወቂያ ለ@abqiet ተዘጋጅቷል።'),
        kb([[cb('Menu', 'm:menu')]]))
      return
    }
    await promptFlowStep(chatId, telegramId, am, flow, step, data, profile)
  }

  async function handleAdMessage(chatId: number, telegramId: number, am: boolean, session: Rec, message: Rec) {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const step = String(session.step)
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const text = typeof message.text === 'string' ? message.text.trim() : ''
    const nextStep = async (s: string) => {
      await saveFlow(telegramId, String(profile.id), 'ad', s, data)
      await promptAdStep(chatId, telegramId, am, s, data, profile)
    }
    if (step === 'title') {
      if (text.trim().length < 5) { await send(token, chatId, L(am, 'Title needs at least 5 characters.', 'ርዕሱ ቢያንስ 5 ፊደላት ይኑረው።')); await promptAdStep(chatId, telegramId, am, 'title', data, profile); return }
      data.title = text.slice(0, 120); return nextStep('subject')
    }
    if (step === 'subject') { data.subject = text.slice(0, 60); return nextStep('description') }
    if (step === 'description') { data.description = text.slice(0, 1000); return nextStep('price') }
    if (step === 'price') {
      const n = Number(text.replace(/[^\d.]/g, ''))
      if (!Number.isFinite(n) || n <= 0) { await send(token, chatId, 'Send a price number.'); await promptAdStep(chatId, telegramId, am, 'price', data, profile); return }
      data.price = Math.round(n)
      return nextStep('price_type')
    }
    if (step === 'area') { data.area = text.slice(0, 120); return nextStep('level') }
    if (step === 'level') {
      data.level = text.slice(0, 200)
      data.levelDraft = parseList(text)
      return nextStep('photo')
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
        await send(token, chatId, L(am, 'Send a photo, or tap Skip.', 'ፎቶ ይላኩ፣ ወይም Skip ይጫኑ።')); await promptAdStep(chatId, telegramId, am, 'photo', data, profile); return
      }
      return createAdFromSession(chatId, telegramId, am, data, profile)
    }
    await promptAdStep(chatId, telegramId, am, step, data, profile)
  }

  // ---- step prompts with Skip / Keep current / Edit / Back / Cancel ----
  const adCurrent = (data: Rec, field: string): unknown => {
    const defaults = (data.defaults as Rec | undefined) ?? {}
    return data[field] !== undefined && data[field] !== '' ? data[field] : defaults[field]
  }

  async function promptBookStep(chatId: number, telegramId: number, am: boolean, step: string, data: Rec, profile: Rec, messageId?: number) {
    const typeHint = L(am, '\nOr type a new value below.', '\nወይም አዲስ እሴት ከታች ይጻፉ።')
    if (step === 'subject') {
      const subs = (Array.isArray(data.subjects) ? data.subjects : []) as string[]
      const perPage = 12
      const pages = Math.max(1, Math.ceil(subs.length / perPage))
      const page = Math.min(Math.max(Number(data.subjectPage ?? 0), 0), pages - 1)
      const rows: Rec[][] = []
      const slice = subs.slice(page * perPage, page * perPage + perPage)
      for (let i = 0; i < slice.length; i += 2) {
        rows.push(slice.slice(i, i + 2).map((sname, j) =>
          btn(`${data.subject === sname ? '✅ ' : '📚 '}${sname}`, `bsub:${page * perPage + i + j}`)))
      }
      if (pages > 1) rows.push([btn('◀', `pk:bs:page:${Math.max(0, page - 1)}`), btn(`${page + 1}/${pages}`, `pk:bs:page:${page}`), btn('▶', `pk:bs:page:${Math.min(pages - 1, page + 1)}`)])
      await editOrSend(chatId, messageId,
        L(am, `Book ${esc(data.teacherName)} · ${money(data.unit, data.type)}\nChoose subject:`, `ይያዙ ${esc(data.teacherName)} · ${money(data.unit, data.type)}\nትምህርት ይምረጡ:`) +
        currentLine(am, data.subject) + typeHint,
        kbOf([...rows, ...navRows(am)]))
      return
    }
    if (step === 'child') {
      const { data: kids } = admin ? await admin.from('children').select('id,name,grade').eq('parent_id', profile.id) : { data: [] }
      const list = (kids as Rec[] | null) ?? []
      await send(token, chatId, L(am, 'Who is this lesson for?', 'ይህ ትምህርት ለማን ነው?'),
        kbOf([...list.map((k) => [btn(`👧 ${esc(k.name)} ${esc(k.grade)}`, `bchild:${k.id}`)]),
          [btn(L(am, '➕ Add child', '➕ ልጅ ጨምር'), 'baddchild')], ...navRows(am)]))
      return
    }
    if (step === 'child_name' || step === 'child_grade') {
      await send(token, chatId,
        (step === 'child_name'
          ? L(am, 'Child name:', 'የልጁ ስም:') + currentLine(am, data.childNameNew)
          : L(am, 'Child grade (e.g. Grade 9):', 'የልጁ ክፍል:')) + typeHint,
        kbOf(navRows(am)))
      return
    }
    if (step === 'date') {
      const days: Rec[][] = []
      for (let i = 0; i < 7; i += 2) {
        const row: Rec[] = []
        for (const j of [i, i + 1]) {
          if (j > 6) continue
          const iso = new Date(Date.now() + j * 86400000).toISOString().slice(0, 10)
          row.push(btn(j === 0 ? `Today ${iso.slice(5)}` : iso, `bdate:${iso}`))
        }
        days.push(row)
      }
      await send(token, chatId,
        L(am, 'Choose date (Skip = today, or type YYYY-MM-DD):', 'ቀን ይምረጡ (Skip = ዛሬ):') + currentLine(am, data.date),
        kbOf([...days, ...navRows(am)]))
      return
    }
    if (step === 'time') {
      const times = ['08:00-09:00', '10:00-11:00', '14:00-15:00', '16:00-17:00', '17:00-18:00', '19:00-20:00']
      const rows: Rec[][] = []
      for (let i = 0; i < times.length; i += 3) rows.push(times.slice(i, i + 3).map((t) => btn(`🕐 ${t}`, `bt:${t}`)))
      await send(token, chatId,
        L(am, 'Time? Tap one (Skip = 16:00-17:00), or send HH:MM-HH:MM:', 'ሰዓት? አንዱን ይጫኑ፣ ወይም ይጻፉ:') + currentLine(am, data.time),
        kbOf([...rows, ...navRows(am)]))
      return
    }
    if (step === 'format') {
      const rows: Rec[][] = []
      if (data.online) rows.push([btn('💻 Online', 'bfmt:Online')])
      if (data.inPerson) rows.push([btn(L(am, '📍 In person', '📍 በአካል'), 'bfmt:In person')])
      if (!rows.length) rows.push([btn('💻 Online', 'bfmt:Online')], [btn(L(am, '📍 In person', '📍 በአካል'), 'bfmt:In person')])
      await send(token, chatId, L(am, 'Format?', 'አይነት?') + currentLine(am, data.format),
        kbOf([...rows, ...navRows(am)]))
      return
    }
    if (step === 'area') {
      const rows: Rec[][] = []
      for (let i = 0; i < PRESET_AREAS.length; i += 2) {
        rows.push(PRESET_AREAS.slice(i, i + 2).map((a, j) => btn(`📍 ${a}`, `ba:${i + j}`)))
      }
      await send(token, chatId,
        L(am, `Area? Tap a preset, or type a custom address. Teacher area: ${esc(data.teacherArea ?? data.area)} (Skip = teacher area)`,
          'አካባቢ? ይምረጡ ወይም የራስዎን አድራሻ ይጻፉ።') + currentLine(am, data.area),
        kbOf([...rows, ...navRows(am)]))
      return
    }
    if (step === 'quantity') {
      const options = data.type === 'hour' ? [0.5, 1, 1.5, 2, 4, 8] : [1, 2, 4, 8, 12]
      await send(token, chatId,
        quantityPrompt(am, data) + L(am, ' Tap one (Skip = 1), or type a number.', ' አንዱን ይጫኑ (Skip = 1)።') +
        currentLine(am, data.quantity),
        kbOf([options.map((q) => btn(String(q), `bq:${q}`)), ...navRows(am)]))
      return
    }
    if (step === 'note') {
      await send(token, chatId,
        L(am, 'Note for teacher? Type it, or Skip for no note.', 'ለመምህሩ ማስታወሻ? ይጻፉ፣ ወይም Skip ይጫኑ።') +
        currentLine(am, data.note),
        kbOf(navRows(am)))
      return
    }
    if (step === 'confirm') {
      const total = Math.round(Number(data.unit) * Number(data.quantity ?? 1))
      await send(token, chatId,
        `${L(am, 'Confirm booking?', 'ቦታ ማስያዝን ያረጋግጣሉ?')}\n👩‍🏫 ${esc(data.teacherName)}\n📚 ${esc(data.subject)}\n📅 ${data.date} ${esc(data.time)} · ${esc(data.format)}\n📍 ${esc(data.area)}\n💰 ${data.quantity} × ${money(data.unit, data.type)} = ${money(total)}${data.note ? `\n📝 ${shortText(data.note)}` : ''}\n${L(am, 'Teacher accepts first, then you pay. Admin checks payment by hand. Edit/Back to change anything; Skip = do not send.', 'መምህሩ መጀመሪያ ይቀበላል፣ ከዚያ ይከፍላሉ።')}`,
        kbOf([[btn(L(am, '✅ Send request', '✅ ጥያቄ ላክ'), 'bconfirm')], ...navRows(am)]))
      return
    }
    await send(token, chatId, L(am, 'Use the buttons, or Cancel.', 'ቁልፎችን ይጠቀሙ።'), kbOf(navRows(am)))
  }

  async function promptAdStep(chatId: number, telegramId: number, am: boolean, step: string, data: Rec, profile: Rec, messageId?: number) {
    const typeHint = L(am, '\nOr type a new value below.', '\nወይም አዲስ እሴት ከታች ይጻፉ።')
    if (step === 'subject') {
      const page = Number(data.subjectPage ?? 0)
      const selected = adCurrent(data, 'subject') ? [String(adCurrent(data, 'subject'))] : []
      await editOrSend(chatId, messageId,
        L(am, 'Subject — tap one:', 'ትምህርት — አንዱን ይጫኑ:') + currentLine(am, adCurrent(data, 'subject')) + typeHint,
        kbOf([...pickerRows(am, SUBJECTS, selected, page, 'as'), ...navRows(am)]))
      return
    }
    if (step === 'level') {
      if (!Array.isArray(data.levelDraft)) data.levelDraft = parseList(adCurrent(data, 'level'))
      const selected = data.levelDraft as string[]
      await editOrSend(chatId, messageId,
        L(am, `Level/grade — tap to select, then Done.\nSelected (${selected.length}): ${shortList(selected) || 'none yet'}`,
          `ደረጃ/ክፍል — ይጫኑ፣ ከዚያ Done።\nየተመረጡ (${selected.length}): ${shortList(selected) || 'ምንም የለም'}`) + typeHint,
        kbOf([...pickerRows(am, GRADES, selected, Number(data.levelPage ?? 0), 'al'), ...navRows(am)]))
      return
    }
    if (step === 'price_type') {
      await send(token, chatId, L(am, 'Price type:', 'የዋጋ አይነት:') + currentLine(am, adCurrent(data, 'priceType')),
        kbOf([PRICE_TYPES.map((t) => btn(t, `adpt:${t}`)), ...navRows(am)]))
      return
    }
    if (step === 'format') {
      await send(token, chatId, L(am, 'Format:', 'አይነት:') + currentLine(am, adCurrent(data, 'format')),
        kbOf([[btn('💻 Online', 'adfmt:online'), btn(L(am, '📍 In person', '📍 በአካል'), 'adfmt:in-person'), btn(L(am, 'Both', 'ሁለቱም'), 'adfmt:both')],
          ...navRows(am)]))
      return
    }
    if (step === 'area') {
      const rows: Rec[][] = []
      for (let i = 0; i < PRESET_AREAS.length; i += 2) {
        rows.push(PRESET_AREAS.slice(i, i + 2).map((a, j) => btn(`📍 ${a}`, `adarea:${i + j}`)))
      }
      await send(token, chatId,
        L(am, 'Area — tap a preset, or type a custom address (public shows area only):', 'አካባቢ — ይምረጡ ወይም ይጻፉ:') +
        currentLine(am, adCurrent(data, 'area')),
        kbOf([...rows, ...navRows(am)]))
      return
    }
    if (step === 'photo') {
      const rows: Rec[][] = []
      for (let i = 0; i < BANNER_LABELS.length; i += 3) {
        rows.push(BANNER_LABELS.slice(i, i + 3).map((label, j) =>
          btn(`${data.banner === bannerUrl(i + j) ? '✅ ' : '🎨 '}${i + j + 1}. ${label}`, `adbanner:${i + j}`)))
      }
      const caption = L(am,
        '📸 Send your own photo, or tap a banner below (number from the picture). Skip = banner for your subject.',
        '📸 የራስዎን ፎቶ ይላኩ፣ ወይም ባነር ይምረጡ። Skip = ለትምህርትዎ ባነር።')
      if (!(await sendPromptPhoto(token, chatId, BANNER_GRID, caption, kbOf([...rows, ...navRows(am)])))) {
        await send(token, chatId, caption, kbOf([...rows, ...navRows(am)]))
      }
      return
    }
    const prompts: Record<string, string> = {
      title: L(am, '➕ Post course ad\nTitle (e.g. Grade 12 Mathematics exam prep):', '➕ ማስታወቂያ\nርዕስ:') + currentLine(am, adCurrent(data, 'title')) + typeHint,
      description: L(am, 'Description (Skip = no description):', 'መግለጫ (Skip = ያለ መግለጫ):') + currentLine(am, adCurrent(data, 'description')) + typeHint,
      price: L(am, 'Price in ETB (number):', 'ዋጋ በብር:') + currentLine(am, adCurrent(data, 'price')) + typeHint,
      photo: L(am, 'Send a photo for the ad, or Skip for no photo:', 'ለማስታወቂያው ፎቶ ይላኩ፣ ወይም Skip ይጫኑ:'),
    }
    await send(token, chatId, prompts[step] ?? L(am, 'Use the buttons, or Cancel.', 'ቁልፎችን ይጠቀሙ።'),
      kbOf(navRows(am)))
  }

  async function promptSimpleStep(chatId: number, telegramId: number, am: boolean, flow: string, step: string, data: Rec, profile: Rec, messageId?: number) {
    const typeHint = L(am, '\nOr type a new value below.', '\nወይም አዲስ እሴት ከታች ይጻፉ።')
    if (flow === 'child' && step === 'grade') {
      const selected = data.grade ? [String(data.grade)] : []
      await editOrSend(chatId, messageId,
        L(am, 'Child grade — tap one (Skip = no grade):', 'የልጁ ክፍል — አንዱን ይጫኑ:') + typeHint,
        kbOf([...pickerRows(am, GRADES, selected, Number(data.gradePage ?? 0), 'cg'), ...navRows(am)]))
      return
    }
    if (flow === 'pay' && step === 'method') {
      const payCaption = `${L(am, 'Pay', 'ይክፈሉ')} ${money(data.amount)}\nTelebirr: ${PAY.telebirr.account} (${PAY.telebirr.name})\nCBE: ${PAY.cbe.account} (${PAY.cbe.name})\n${L(am, 'Choose how you paid:', 'እንዴት እንደከፈሉ ይምረጡ:')}`
      const payKb = kbOf([[btn('📱 Telebirr', 'paym:telebirr'), btn('🏦 CBE', 'paym:cbe')], ...navRows(am)])
      if (!(await sendPromptPhoto(token, chatId, FLOW_IMAGES.payment, payCaption, payKb))) {
        await send(token, chatId, payCaption, payKb)
      }
      return
    }
    if (flow === 'pay' && step === 'reference') {
      const m = data.method === 'cbe' ? PAY.cbe : PAY.telebirr
      await send(token, chatId,
        `${L(am, 'Pay to', 'ይክፈሉ')}: ${data.method === 'cbe' ? 'CBE' : 'Telebirr'} ${m.account} (${m.name})\n${L(am, 'Amount', 'መጠን')}: ${money(data.amount)}\n${L(am, 'Then send the transaction reference here. Admin checks by hand — never auto-approved.', 'ከዚያ የግብይት ማጣቀሻውን እዚህ ይላኩ።')}`,
        kbOf(navRows(am)))
      return
    }
    const prompts: Record<string, string> = {
      'child:name': L(am, 'Child name:', 'የልጁ ስም:') + currentLine(am, data.name) + typeHint,
      'profile:name': L(am, 'New name (Keep current / Skip = no change):', 'አዲስ ስም:') + currentLine(am, profile.name) + typeHint,
      'profile:phone': L(am, 'Phone number (Keep current / Skip = no change):', 'ስልክ ቁጥር:') + currentLine(am, profile.phone) + typeHint,
      'attendance:code': L(am, '📍 Send the 6-digit attendance code from your teacher (Skip = not now):', '📍 ከሙምህርዎ የተሰጠውን 6-አሃዝ ኮድ ይላኩ:'),
      'admin_pay:reason': 'Rejection reason (student sees it). Skip = standard reason:',
      'admin_teacher:reason': 'Rejection reason (teacher sees it). Skip = standard reason:',
      'announce:text': L(am, '📢 Send announcement text for @abqiet group (Skip = do not post):', '📢 ለ@abqiet ማስታወቂያ ይላኩ:'),
    }
    await send(token, chatId, prompts[`${flow}:${step}`] ?? L(am, 'Use the buttons, or Cancel.', 'ቁልፎችን ይጠቀሙ።'),
      kbOf(navRows(am)))
  }

  async function promptFlowStep(chatId: number, telegramId: number, am: boolean, flow: string, step: string, data: Rec, profile: Rec, messageId?: number) {
    if (flow === 'verify') return promptStep(chatId, am, step, data, String(profile.id), messageId)
    if (flow === 'book') return promptBookStep(chatId, telegramId, am, step, data, profile, messageId)
    if (flow === 'ad') return promptAdStep(chatId, telegramId, am, step, data, profile, messageId)
    return promptSimpleStep(chatId, telegramId, am, flow, step, data, profile, messageId)
  }

  function flowPrevStep(flow: string, step: string, data: Rec, profile: Rec): string | null {
    if (flow === 'verify') {
      const order = ['name', 'subjects', 'grades', 'area', 'custom_city', 'custom_sub_city',
        'custom_kebele', 'custom_landmark', 'format', 'price', 'price_type', 'bio', ...DOC_STEPS]
      if (step === 'format' && !data.custom) return 'area'
      const i = order.indexOf(step)
      return i > 0 ? order[i - 1] : null
    }
    if (flow === 'book') {
      if (step === 'child' && data.adId) return null
      const map: Record<string, string> = {
        child: 'subject', child_name: 'child', child_grade: 'child_name',
        date: needsChild(profile) ? 'child' : data.adId ? '' : 'subject', time: 'date', format: 'time',
        area: 'format', quantity: data.format === 'In person' ? 'area' : 'format',
        note: 'quantity', confirm: 'note',
      }
      return map[step] || null
    }
    if (flow === 'ad') {
      const order = ['title', 'subject', 'description', 'price', 'price_type', 'format', 'area', 'level', 'photo']
      const i = order.indexOf(step)
      return i > 0 ? order[i - 1] : null
    }
    if (flow === 'child' && step === 'grade') return 'name'
    if (flow === 'pay' && step === 'reference') return 'method'
    return null
  }

  async function confirmBooking(chatId: number, telegramId: number, am: boolean, data: Rec, profile: Rec) {
    if (!admin) return
    const { error } = await admin.rpc('bot_create_booking', {
      p_actor: profile.id, p_teacher: data.teacherId, p_ad: data.adId ?? null,
      p_child: data.childId ?? null, p_subject: data.subject, p_date: data.date,
      p_time: data.time, p_format: data.format, p_area: data.area,
      p_quantity: data.quantity ?? 1, p_note: data.note ?? '',
    })
    await clearSession(telegramId)
    if (error) { await send(token, chatId, `⚠️ ${error.message}`, kb([[cb('Menu', 'm:menu')]])); return }
    await send(token, chatId, L(am, '✅ Request sent to teacher. You pay after teacher accepts.', '✅ ጥያቄ ለሙምህሩ ተልኳል። መምህሩ ከተቀበለ በኋላ ይከፍላሉ።'),
      kb([[cb('📚 My bookings', 'm:bookings')], [cb('Menu', 'm:menu')]]))
  }

  async function createAdFromSession(chatId: number, telegramId: number, am: boolean, data: Rec, profile: Rec) {
    if (!admin) return
    const { error } = await admin.rpc('bot_create_ad', {
      p_actor: profile.id, p_title: adCurrent(data, 'title'), p_subject: adCurrent(data, 'subject'),
      p_description: adCurrent(data, 'description') ?? '', p_price: adCurrent(data, 'price'),
      p_price_type: adCurrent(data, 'priceType') ?? 'lesson',
      p_format: adCurrent(data, 'format') ?? 'both', p_area: adCurrent(data, 'area') ?? '',
      p_level: adCurrent(data, 'level') ?? '', p_duration: 60,
      p_images: Array.isArray(data.images) && data.images.length ? data.images : [String(data.banner || bannerForSubjectBot(adCurrent(data, 'subject')))],
    })
    await clearSession(telegramId)
    if (error) { await send(token, chatId, `⚠️ ${error.message}`, kb([[cb('Menu', 'm:menu')]])); return }
    const { data: t } = await admin.from('teachers').select('verified').eq('user_id', profile.id).maybeSingle()
    await send(token, chatId,
      t?.verified
        ? L(am, '✅ Ad posted and public in Course ads.', '✅ ማስታወቂያ ተለጥፏል።')
        : L(am, '✅ Ad saved. It becomes public after admin verifies you (/verify).', '✅ ማስታወቂያ ተቀምጧል። ከተረጋገጡ በኋላ ለህዝብ ይታያል።'),
      kb([[cb('🪪 My ads', 'm:myads')], [cb('Menu', 'm:menu')]]))
  }

  /** Keep current / Skip advance for the active flow step. */
  async function advanceFlow(chatId: number, telegramId: number, am: boolean, session: Rec, action: 'keep' | 'skip') {
    const profile = await profileFor(telegramId)
    if (!profile || !admin) return
    const flow = String(session.flow ?? 'verify'), step = String(session.step)
    const data: Rec = { ...((session.data as Rec) ?? {}) }
    const go = async (nextStep: string) => {
      if (flow === 'verify') await saveSession(telegramId, String(profile.id), nextStep, data)
      else await saveFlow(telegramId, String(profile.id), flow, nextStep, data)
      await promptFlowStep(chatId, telegramId, am, flow, nextStep, data, profile)
    }
    const need = async (en: string, amText: string) => {
      await send(token, chatId, L(am, en, amText))
      await promptFlowStep(chatId, telegramId, am, flow, step, data, profile)
    }

    if (flow === 'verify') {
      if (step === 'subjects' || step === 'grades') {
        const existing = (data.existing as Rec | undefined) ?? {}
        if (action === 'skip') {
          const kept = parseList(existing[step])
          if (step === 'subjects') { data.subjects = kept; data.subjectsDraft = kept; return go('grades') }
          data.grades = kept.join(', '); data.gradesDraft = kept; return go('area')
        }
        const draft = parseList(step === 'subjects' ? data.subjectsDraft : data.gradesDraft)
        if (!draft.length) return need('Select at least one, then Done — or tap Skip to keep the saved list.', 'ቢያንስ አንዱን ይምረጡ፣ ወይም Skip ይጫኑ።')
        if (step === 'subjects') { data.subjects = draft; return go('grades') }
        data.grades = draft.join(', '); return go('area')
      }
      await handleSessionMessage(chatId, telegramId, am, session,
        { text: action === 'keep' ? '-' : 'skip' })
      return
    }

    if (flow === 'book') {
      const today = new Date().toISOString().slice(0, 10)
      switch (step) {
        case 'subject':
          if (data.subject) return bookingNext(chatId, telegramId, am, data, profile)
          return need('Choose a subject first — tap one or type it.', 'መጀመሪያ ትምህርት ይምረጡ።')
        case 'child':
          if (data.childId) return bookingNext(chatId, telegramId, am, data, profile)
          return need('Choose your child, or tap Add child.', 'ልጅዎን ይምረጡ።')
        case 'child_name': case 'child_grade':
          return need('This one is needed — type it, or Cancel.', 'ይህ ያስፈልጋል — ይጻፉ።')
        case 'date':
          data.date = action === 'keep' ? String(data.date ?? today) : today
          return go('time')
        case 'time':
          data.time = action === 'keep' ? String(data.time ?? '16:00-17:00') : '16:00-17:00'
          return go('format')
        case 'format': {
          const fallback = data.online ? 'Online' : 'In person'
          data.format = action === 'keep' ? String(data.format ?? fallback) : fallback
          return go(data.format === 'In person' ? 'area' : 'quantity')
        }
        case 'area':
          data.area = action === 'keep'
            ? String(data.area ?? data.teacherArea ?? '')
            : String(data.teacherArea ?? data.area ?? '')
          return go('quantity')
        case 'quantity':
          data.quantity = action === 'keep' ? Number(data.quantity ?? 1) : 1
          return go('note')
        case 'note':
          data.note = action === 'keep' ? String(data.note ?? '') : ''
          await saveFlow(telegramId, String(profile.id), 'book', 'confirm', data)
          return promptBookStep(chatId, telegramId, am, 'confirm', data, profile)
        case 'confirm':
          if (action === 'keep') return confirmBooking(chatId, telegramId, am, data, profile)
          await clearSession(telegramId)
          await send(token, chatId, L(am, 'Not sent. You can book again from Teachers.', 'አልተላከም።'))
          return mainMenu(chatId, telegramId, am)
      }
    }

    if (flow === 'ad') {
      const order = ['title', 'subject', 'description', 'price', 'price_type', 'format', 'area', 'level', 'photo']
      const nextStep = order[order.indexOf(step) + 1]
      if (step === 'photo') return createAdFromSession(chatId, telegramId, am, data, profile)
      if (step === 'level') {
        if (action === 'keep') {
          const draft = parseList(data.levelDraft)
          data.level = draft.length ? draft.join(', ') : String(adCurrent(data, 'level') ?? '')
        } else {
          data.level = String((data.defaults as Rec | undefined)?.level ?? '')
          data.levelDraft = parseList(data.level)
        }
        return go('photo')
      }
      if (action === 'skip') {
        const defaults = (data.defaults as Rec | undefined) ?? {}
        const field = step === 'price_type' ? 'priceType' : step
        if (defaults[field] !== undefined) data[field] = defaults[field]
        else if (step === 'description' || step === 'area') data[field] = ''
        else if (step === 'price_type') data.priceType = 'lesson'
        else if (step === 'format') data.format = 'both'
      }
      const value = adCurrent(data, step === 'price_type' ? 'priceType' : step)
      if ((step === 'title' && String(value ?? '').trim().length < 5) ||
          (step === 'subject' && !String(value ?? '').trim()) ||
          (step === 'price' && !(Number(value) > 0))) {
        return need('This one is needed for the ad — tap Edit and type it, or choose above.', 'ይህ ለማስታወቂያው ያስፈልጋል።')
      }
      if (nextStep) return go(nextStep)
    }

    if (flow === 'child') {
      if (step === 'name') {
        if (data.name) return go('grade')
        return need('Type the child name, or Cancel.', 'የልጁን ስም ይጻፉ።')
      }
      const { error } = await admin.rpc('bot_add_child', {
        p_actor: profile.id, p_name: data.name,
        p_grade: action === 'keep' ? String(data.grade ?? '') : '',
      })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Child added.', '✅ ልጅ ተጨምሯል።'),
        kb([[cb('👧 My children', 'm:children')], [cb('Menu', 'm:menu')]]))
      return
    }
    if (flow === 'profile') {
      await clearSession(telegramId)
      await send(token, chatId, L(am, '✅ Kept current — no change.', '✅ አሁን ያለው ተቆይቷል።'))
      return handleNativeCallback(chatId, telegramId, am, 'm:profile').then(() => undefined)
    }
    if (flow === 'pay') return need(step === 'method' ? 'Choose Telebirr or CBE — or Cancel.' : 'Send the transaction reference — or Cancel.', 'ቴሌብር ወይም CBE ይምረጡ።')
    if (flow === 'attendance' || flow === 'announce') {
      await clearSession(telegramId)
      return mainMenu(chatId, telegramId, am)
    }
    if (flow === 'admin_pay' || flow === 'admin_teacher') {
      const reason = 'Rejected by admin — please contact Abqi help 0995270894.'
      const { error } = flow === 'admin_pay'
        ? await admin.rpc('bot_decide_payment', { p_actor: profile.id, p_booking: data.bookingId, p_approve: false, p_reason: reason })
        : await admin.rpc('bot_decide_teacher', { p_actor: profile.id, p_teacher: data.teacherId, p_approve: false, p_reason: reason })
      await clearSession(telegramId)
      await send(token, chatId, error ? `⚠️ ${error.message}` : '✅ Rejected with standard reason.',
        kb([[cb('Menu', 'm:menu')]]))
      return
    }
  }

  /** f:keep / f:skip / f:edit / f:back / f:cancel and picker callbacks. */
  async function handleFlowCallback(chatId: number, telegramId: number, am: boolean, data: string, messageId?: number): Promise<boolean> {
    if (!admin) return false
    const profile = await profileFor(telegramId)
    if (!profile) { await mainMenu(chatId, telegramId, am); return true }
    const session = await loadSession(telegramId)
    if (!session || session.expired || String(session.profile_id) !== String(profile.id)) {
      await mainMenu(chatId, telegramId, am); return true
    }
    const flow = String(session.flow ?? 'verify'), step = String(session.step)
    const sessData: Rec = { ...((session.data as Rec) ?? {}) }
    const save = async (nextStep: string) => {
      if (flow === 'verify') await saveSession(telegramId, String(profile.id), nextStep, sessData)
      else await saveFlow(telegramId, String(profile.id), flow, nextStep, sessData)
    }

    if (data === 'f:cancel') {
      await clearSession(telegramId)
      await send(token, chatId, L(am, 'Cancelled.', 'ተሰርዟል።'))
      await mainMenu(chatId, telegramId, am); return true
    }
    if (data === 'f:edit') {
      await send(token, chatId, L(am, '✏️ Edit: type the new value below, or tap a choice.', '✏️ ቀይር: አዲሱን እሴት ከታች ይጻፉ።'))
      await promptFlowStep(chatId, telegramId, am, flow, step, sessData, profile)
      return true
    }
    if (data === 'f:back') {
      const prev = flowPrevStep(flow, step, sessData, profile)
      if (!prev) { await mainMenu(chatId, telegramId, am); return true }
      await save(prev)
      await promptFlowStep(chatId, telegramId, am, flow, prev, sessData, profile)
      return true
    }
    if (data === 'f:keep' || data === 'f:skip') {
      await advanceFlow(chatId, telegramId, am, session, data === 'f:keep' ? 'keep' : 'skip')
      return true
    }

    // Verify choice buttons
    if (flow === 'verify' && data.startsWith('va:')) {
      if (data === 'va:custom') { sessData.custom = (sessData.custom as Rec) ?? {}; await save('custom_city'); await promptStep(chatId, am, 'custom_city', sessData, String(profile.id)); return true }
      sessData.area = PRESET_AREAS[Number(data.slice(3))] ?? sessData.area
      delete sessData.custom
      await save('format'); await promptStep(chatId, am, 'format', sessData, String(profile.id)); return true
    }
    if (flow === 'verify' && data.startsWith('vf:')) {
      const v = data.slice(3)
      sessData.online = v === 'online' || v === 'both'
      sessData.in_person = v !== 'online'
      await save('price'); await promptStep(chatId, am, 'price', sessData, String(profile.id)); return true
    }
    if (flow === 'verify' && data.startsWith('vpt:')) {
      sessData.price_type = data.slice(4)
      await save('bio'); await promptStep(chatId, am, 'bio', sessData, String(profile.id)); return true
    }
    // Booking choice buttons
    if (flow === 'book' && data.startsWith('ba:')) {
      sessData.area = PRESET_AREAS[Number(data.slice(3))] ?? sessData.area
      await save('quantity'); await promptBookStep(chatId, telegramId, am, 'quantity', sessData, profile); return true
    }
    if (flow === 'book' && data.startsWith('bt:')) {
      sessData.time = data.slice(3)
      await save('format'); await promptBookStep(chatId, telegramId, am, 'format', sessData, profile); return true
    }
    if (flow === 'book' && data.startsWith('bq:')) {
      sessData.quantity = Number(data.slice(3))
      await save('note'); await promptBookStep(chatId, telegramId, am, 'note', sessData, profile); return true
    }
    if (flow === 'book' && data === 'baddchild') {
      await save('child_name'); await promptBookStep(chatId, telegramId, am, 'child_name', sessData, profile); return true
    }
    if (flow === 'ad' && data.startsWith('adbanner:')) {
      sessData.banner = bannerUrl(Number(data.slice('adbanner:'.length)) || 0)
      await saveFlow(telegramId, String(profile.id), 'ad', 'photo', sessData)
      await createAdFromSession(chatId, telegramId, am, sessData, profile)
      return true
    }
    if (flow === 'ad' && data.startsWith('adarea:')) {
      sessData.area = PRESET_AREAS[Number(data.slice(7))] ?? sessData.area
      await save('level'); await promptAdStep(chatId, telegramId, am, 'level', sessData, profile); return true
    }

    // Pickers: pk:<prefix>:<index|page|done|clear>[:<page>]
    if (data.startsWith('pk:')) {
      const [, prefix, arg, pageArg] = data.split(':')
      const page = Number(pageArg ?? 0)
      const toggle = (items: string[], draftKey: string, pageKey: string, base?: unknown) => {
        const draft = Array.isArray(sessData[draftKey])
          ? parseList(sessData[draftKey]) : parseList(base)
        const item = items[Number(arg)]
        sessData[draftKey] = draft.includes(item) ? draft.filter((x) => x !== item) : [...draft, item]
        sessData[pageKey] = page
      }
      if (prefix === 'vs' && flow === 'verify') {
        if (arg === 'all') {
          const draft = Array.isArray(sessData.subjectsDraft)
            ? parseList(sessData.subjectsDraft)
            : parseList(sessData.subjects ?? (sessData.existing as Rec | undefined)?.subjects)
          sessData.subjectsDraft = CURRICULUM.every((item) => draft.includes(item))
            ? draft.filter((x) => !CURRICULUM.includes(x))
            : [...new Set([...draft, ...CURRICULUM])]
          sessData.subjectsPage = page
        }
        else if (arg === 'page') sessData.subjectsPage = page
        else if (arg === 'clear') { sessData.subjectsDraft = []; sessData.subjectsPage = page }
        else if (arg === 'done') {
          const draft = parseList(sessData.subjectsDraft)
          if (!draft.length) { await send(token, chatId, L(am, 'Select at least one subject, or tap Skip.', 'ቢያንስ አንድ ትምህርት ይምረጡ፣ ወይም Skip ይጫኑ።')); return true }
          sessData.subjects = draft; await save('grades')
          await promptStep(chatId, am, 'grades', sessData, String(profile.id)); return true
        } else toggle(SUBJECTS, 'subjectsDraft', 'subjectsPage', sessData.subjects ?? (sessData.existing as Rec | undefined)?.subjects)
        await save('subjects')
        await promptStep(chatId, am, 'subjects', sessData, String(profile.id), messageId); return true
      }
      if (prefix === 'vg' && flow === 'verify') {
        if (arg === 'page') sessData.gradesPage = page
        else if (arg === 'clear') { sessData.gradesDraft = []; sessData.gradesPage = page }
        else if (arg === 'done') {
          const draft = parseList(sessData.gradesDraft)
          if (!draft.length) { await send(token, chatId, L(am, 'Select at least one grade, or tap Skip.', 'ቢያንስ አንድ ክፍል ይምረጡ፣ ወይም Skip ይጫኑ።')); return true }
          sessData.grades = draft.join(', '); await save('area')
          await promptStep(chatId, am, 'area', sessData, String(profile.id)); return true
        } else toggle(GRADES, 'gradesDraft', 'gradesPage', sessData.grades ?? (sessData.existing as Rec | undefined)?.grades)
        await save('grades')
        await promptStep(chatId, am, 'grades', sessData, String(profile.id), messageId); return true
      }
      if (prefix === 'as' && flow === 'ad') {
        if (arg === 'page') sessData.subjectPage = page
        else if (arg === 'clear') { sessData.subject = ''; sessData.subjectPage = page }
        else if (arg === 'done') {
          if (!String(adCurrent(sessData, 'subject') ?? '').trim()) {
            await send(token, chatId, L(am, 'Tap a subject first, or Skip.', 'መጀመሪያ ትምህርት ይጫኑ።')); return true
          }
          await save('description'); await promptAdStep(chatId, telegramId, am, 'description', sessData, profile); return true
        } else { sessData.subject = SUBJECTS[Number(arg)]; sessData.subjectPage = page }
        await save('subject')
        await promptAdStep(chatId, telegramId, am, 'subject', sessData, profile, messageId); return true
      }
      if (prefix === 'al' && flow === 'ad') {
        if (arg === 'page') sessData.levelPage = page
        else if (arg === 'clear') { sessData.levelDraft = []; sessData.levelPage = page }
        else if (arg === 'done') {
          sessData.level = parseList(sessData.levelDraft).join(', ')
          await save('photo'); await promptAdStep(chatId, telegramId, am, 'photo', sessData, profile); return true
        } else toggle(GRADES, 'levelDraft', 'levelPage', adCurrent(sessData, 'level'))
        await save('level')
        await promptAdStep(chatId, telegramId, am, 'level', sessData, profile, messageId); return true
      }
      if (prefix === 'bs' && flow === 'book') {
        sessData.subjectPage = page
        await save('subject')
        await promptBookStep(chatId, telegramId, am, 'subject', sessData, profile, messageId); return true
      }
      if (prefix === 'cg' && flow === 'child') {
        if (arg === 'page') sessData.gradePage = page
        else if (arg === 'clear') { sessData.grade = ''; sessData.gradePage = page }
        else if (arg === 'done') {
          await advanceFlow(chatId, telegramId, am, { ...session, data: sessData }, 'keep'); return true
        } else { sessData.grade = GRADES[Number(arg)]; sessData.gradePage = page }
        await save('grade')
        await promptSimpleStep(chatId, telegramId, am, 'child', 'grade', sessData, profile, messageId); return true
      }
    }
    return false
  }

  async function handleNativeCallback(
    chatId: number, telegramId: number, amIn: boolean, data: string, messageId?: number,
    tgUser?: Rec
  ): Promise<boolean> {
    if (!admin) return false
    const am = await langFor(telegramId, amIn)
    const profile = await profileFor(telegramId)
    if (data === 'lang:am' || data === 'lang:en') {
      if (profile) await admin.from('profiles').update({ preferred_locale: data.slice(5) }).eq('id', profile.id)
      await mainMenu(chatId, telegramId, data === 'lang:am')
      return true
    }
    if (data === 'm:cancel' || data === 'f:cancel') {
      await clearSession(telegramId)
      await mainMenu(chatId, telegramId, am); return true
    }
    if (data.startsWith('f:') || data.startsWith('pk:') || data.startsWith('va:') ||
        data.startsWith('vf:') || data.startsWith('vpt:') || data.startsWith('ba:') ||
        data.startsWith('bt:') || data.startsWith('bq:') || data.startsWith('adarea:') ||
        data === 'baddchild' || data.startsWith('adbanner:')) {
      return handleFlowCallback(chatId, telegramId, am, data, messageId)
    }
    if (data === 'm:menu') { await mainMenu(chatId, telegramId, am); return true }
    if (data === 'm:avatar') { await showAvatarPicker(chatId, telegramId, am); return true }
    if (data.startsWith('avatar:')) {
      if (!profile) { await showRegisterPicker(chatId, am, []); return true }
      const url = avatarUrl(Math.min(11, Math.max(0, Number(data.slice(7)) || 0)))
      const { error } = await admin.from('profiles').update({ avatar_url: url }).eq('id', profile.id)
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Profile image saved.', '✅ የመገለጫ ምስል ተቀምጧል።'),
        kb([[cb('⬅ Menu', 'm:menu')]]))
      if (!error) await mainMenu(chatId, telegramId, am)
      return true
    }
    if (data === 'm:register') {
      if (profile) await showRoles(chatId, telegramId, am, false)
      else await showRegisterPicker(chatId, am, [])
      return true
    }
    if (data === 'm:roles') { await showRoles(chatId, telegramId, am, true); return true }
    if (data.startsWith('reg:tgl:')) {
      if (profile) { await showRoles(chatId, telegramId, am, false); return true }
      const sel = data.slice('reg:tgl:'.length)
      await showRegisterPicker(chatId, am, sel === '-' ? [] : sel.split(','), messageId)
      return true
    }
    if (data.startsWith('reg:done:')) {
      const sel = data.slice('reg:done:'.length)
      const chosen = sel === '-' ? [] : sel.split(',')
      if (!chosen.length) {
        await send(token, chatId, L(am, 'Choose at least one role — Teacher, Student or Parent — then Done.', 'ቢያንስ አንድ ሚና ይምረጡ — መምህር፣ ተማሪ ወይም ወላጅ — ከዚያ ጨርሻለሁ።'))
        await showRegisterPicker(chatId, am, [], messageId)
        return true
      }
      const { profile: createdProfile, created, error } =
        await createBotAccount(telegramId, tgUser, chosen)
      if (error || !createdProfile) {
        await send(token, chatId, L(am,
          error === 'disabled'
            ? 'This account is disabled. Help: 0995270894'
            : 'Registration failed. Please try again, or register in the Mini App. Help: 0995270894',
          'ምዝገባ አልተሳካም። እባክዎ እንደገና ይሞክሩ። እገዛ: 0995270894'),
          kb([[cb(L(am, '📝 Register', '📝 ይመዝገቡ'), 'm:register')], [cb('⬅ Menu', 'm:menu')]]))
        return true
      }
      await send(token, chatId, L(am,
        `${created ? '🎉 Welcome to Abqi!' : '✅ Roles updated.'} Your roles: ${heldRolesText(am, createdProfile)}.${hasRole(createdProfile, 'teacher') && String(createdProfile.role) !== 'owner' ? '\nTeacher: send /verify to get verified and post course ads.' : ''}`,
        `${created ? '🎉 ወደ አብቂ እንኳን በደህና መጡ!' : '✅ ሚናዎች ተዘምነዋል።'} ሚናዎችዎ: ${heldRolesText(am, createdProfile)}።`),
        kb([[cb('⬅ Menu', 'm:menu')]]))
      await ensureDefaultAvatar(createdProfile)
      await showAvatarPicker(chatId, telegramId, am)
      return true
    }
    if (data.startsWith('role:add:')) {
      const [, , role, ...nextParts] = data.split(':')
      const next = nextParts.join(':')
      if (!profile) { await showRegisterPicker(chatId, am, []); return true }
      const { profile: updated, error } = await addSelfRole(telegramId, role)
      if (error || !updated) {
        await send(token, chatId, L(am,
          error === 'not_self_role'
            ? 'That role cannot be added by yourself. Admin is given by the owner only.'
            : error === 'disabled'
              ? 'This account is disabled. Help: 0995270894'
              : 'Could not add that role. Please try /roles again.',
          'ሚናውን መጨመር አልተቻለም። እባክዎ /roles እንደገና ይሞክሩ።'))
        await showRoles(chatId, telegramId, am, true)
        return true
      }
      await send(token, chatId, L(am,
        `✅ ${roleLabel(am, role)} added. Your roles: ${heldRolesText(am, updated)}`,
        `✅ ${roleLabel(am, role)} ተጨምሯል። ሚናዎችዎ: ${heldRolesText(am, updated)}`))
      if (next === 'verify') { await startVerify(chatId, telegramId, am); return true }
      if (next === 'roles') { await showRoles(chatId, telegramId, am, true); return true }
      if (next === 'register') { await showRoles(chatId, telegramId, am, false); return true }
      if (next === 'postad') return handleNativeCallback(chatId, telegramId, am, 'm:postad', messageId, tgUser)
      if (next === 'children') return handleNativeCallback(chatId, telegramId, am, 'm:children', messageId, tgUser)
      if (next.startsWith('bookt:')) { await startBooking(chatId, telegramId, am, 't', next.slice(6)); return true }
      if (next.startsWith('bookad:')) { await startBooking(chatId, telegramId, am, 'ad', next.slice(7)); return true }
      if (next.startsWith('pay:')) return handleNativeCallback(chatId, telegramId, am, next, messageId, tgUser)
      await mainMenu(chatId, telegramId, am)
      return true
    }
    if (data.startsWith('role:switch:')) {
      const role = data.slice('role:switch:'.length)
      if (!profile) { await showRegisterPicker(chatId, am, []); return true }
      const { profile: updated, error } = await switchActiveRole(telegramId, role)
      if (error || !updated) {
        await send(token, chatId, L(am,
          error === 'owner_fixed'
            ? '👑 Owner is one fixed account and cannot switch away.'
            : 'You do not hold that role yet — add it first.',
          error === 'owner_fixed'
            ? '👑 ባለቤት አንድ ቋሚ መለያ ነው፣ መቀየር አይችልም።'
            : 'ይህን ሚና ገና አልያዙም — መጀመሪያ ይጨምሩት።'))
      } else {
        await send(token, chatId, L(am,
          `✅ Main role is now ${roleLabel(am, role)}. Your roles: ${heldRolesText(am, updated)}`,
          `✅ ዋና ሚና አሁን ${roleLabel(am, role)} ነው። ሚናዎችዎ: ${heldRolesText(am, updated)}`))
      }
      await mainMenu(chatId, telegramId, am)
      return true
    }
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
        await promptBookStep(chatId, telegramId, am, 'time', sessData, profile); return true
      }
      if (data.startsWith('bfmt:') && session.flow === 'book') {
        sessData.format = data.slice(5)
        if (sessData.format === 'In person') {
          await saveFlow(telegramId, String(profile.id), 'book', 'area', sessData)
          await promptBookStep(chatId, telegramId, am, 'area', sessData, profile); return true
        }
        sessData.area = sessData.teacherArea || sessData.area || 'Online'
        await saveFlow(telegramId, String(profile.id), 'book', 'quantity', sessData)
        await promptBookStep(chatId, telegramId, am, 'quantity', sessData, profile); return true
      }
      if (data === 'bconfirm' && session.flow === 'book') {
        await confirmBooking(chatId, telegramId, am, sessData, profile); return true
      }
      if (data.startsWith('adpt:') && session.flow === 'ad') {
        sessData.priceType = data.slice(5)
        await saveFlow(telegramId, String(profile.id), 'ad', 'format', sessData)
        await promptAdStep(chatId, telegramId, am, 'format', sessData, profile)
        return true
      }
      if (data.startsWith('adfmt:') && session.flow === 'ad') {
        sessData.format = data.slice(6)
        await saveFlow(telegramId, String(profile.id), 'ad', 'area', sessData)
        await promptAdStep(chatId, telegramId, am, 'area', sessData, profile); return true
      }
      if (data.startsWith('paym:') && session.flow === 'pay') {
        sessData.method = data.slice(5)
        await saveFlow(telegramId, String(profile.id), 'pay', 'reference', sessData)
        await promptSimpleStep(chatId, telegramId, am, 'pay', 'reference', sessData, profile)
        return true
      }
    }

    if (!profile) { await mainMenu(chatId, telegramId, am); return true }
    if (data.startsWith('pay:')) {
      const bookingId = data.slice(4)
      if (!hasRole(profile, 'learner', 'parent')) {
        await send(token, chatId,
          L(am, 'Payment needs the Student or Parent role. Add one and payment continues:',
            'ለክፍያ የተማሪ ወይም የወላጅ ሚና ያስፈልጋል። አንዱን ይጨምሩ:'),
          kb([
            [cb(L(am, '➕ Add Student role', '➕ የተማሪ ሚና ጨምር'), `role:add:learner:pay:${bookingId}`)],
            [cb(L(am, '➕ Add Parent role', '➕ የወላጅ ሚና ጨምር'), `role:add:parent:pay:${bookingId}`)],
            [cb('⬅ Menu', 'm:menu')],
          ]))
        return true
      }
      const { data: b } = await admin.from('bookings').select('*').eq('id', bookingId).eq('parent_id', profile.id).maybeSingle()
      if (!b || b.status !== 'accepted') { await send(token, chatId, L(am, 'Payment is after teacher accepts.', 'ክፍያ መምህሩ ከተቀበለ በኋላ ነው።')); return true }
      const payData: Rec = { bookingId, amount: b.price_etb }
      await saveFlow(telegramId, String(profile.id), 'pay', 'method', payData)
      await promptSimpleStep(chatId, telegramId, am, 'pay', 'method', payData, profile)
      return true
    }
    if (data.startsWith('cancelbk:')) {
      if (!hasRole(profile, 'learner', 'parent')) {
        await send(token, chatId, L(am, 'Only the student/parent who booked can cancel. See /roles.', 'የያዘው ተማሪ/ወላጅ ብቻ መሰረዝ ይችላል። /roles ይመልከቱ።'))
        return true
      }
      const { error } = await admin.rpc('bot_cancel_booking', { p_actor: profile.id, p_booking: data.slice(9) })
      await send(token, chatId, error ? `⚠️ ${error.message}` : L(am, '✅ Booking cancelled.', '✅ ተሰርዟል።'),
        kb([[cb('📚 My bookings', 'm:bookings')]])); return true
    }
    if (data === 'm:requests') {
      if (!hasRole(profile, 'teacher')) {
        await send(token, chatId, L(am, 'Booking requests are for teachers. Add the Teacher role first:', 'ጥያቄዎች ለሙምህራን ናቸው። መጀመሪያ የመምህር ሚና ይጨምሩ:'),
          kb([[cb(L(am, '➕ Add Teacher role', '➕ የመምህር ሚና ጨምር'), 'role:add:teacher:verify')], [cb('⬅ Menu', 'm:menu')]]))
        return true
      }
      const { data: list } = await admin.from('bookings').select('*').eq('teacher_id', profile.id).eq('status', 'requested').order('created_at', { ascending: false }).limit(10)
      const rowsList = (list as Rec[] | null) ?? []
      if (!rowsList.length) { await send(token, chatId, L(am, 'No new requests.', 'አዳዲስ ጥያቄዎች የሉም።'), kb([[cb('Menu', 'm:menu')]])); return true }
      await send(token, chatId, rowsList.map((b, i) => `${i + 1}. ${bookingLine(b)}`).join('\n\n'),
        kb([...rowsList.map((b) => [cb(`📥 ${esc(b.subject).slice(0, 24)}`, `bk:${b.id}`)]), [cb('Menu', 'm:menu')]]))
      return true
    }
    if (data.startsWith('reqacc:') || data.startsWith('reqdec:')) {
      if (!hasRole(profile, 'teacher')) { await send(token, chatId, L(am, 'Only teachers decide booking requests. See /roles.', 'መምህራን ብቻ ጥያቄዎችን ይወስናሉ። /roles ይመልከቱ።')); return true }
      const accept = data.startsWith('reqacc:')
      const { error } = await admin.rpc('bot_teacher_decide_booking', {
        p_actor: profile.id, p_booking: data.slice(7), p_accept: accept, p_reason: accept ? null : 'Declined by teacher',
      })
      await send(token, chatId, error ? `⚠️ ${error.message}` : accept ? '✅ Accepted — student can pay now.' : '✅ Declined.',
        kb([[cb('📥 Requests', 'm:requests')], [cb('Menu', 'm:menu')]])); return true
    }
    if (data === 'm:postad') {
      if (!hasRole(profile, 'teacher')) {
        await send(token, chatId, L(am, 'Only teachers post ads. Add the Teacher role and posting continues:', 'መምህራን ብቻ ማስታወቂያ ይለጥፋሉ። የመምህር ሚና ይጨምሩ:'),
          kb([[cb(L(am, '➕ Add Teacher role', '➕ የመምህር ሚና ጨምር'), 'role:add:teacher:postad')], [cb('⬅ Menu', 'm:menu')]]))
        return true
      }
      const t = await teacherRow(String(profile.id))
      const adData: Rec = { defaults: t ? {
        subject: parseList(t.subjects)[0] ?? '', price: t.price_etb ?? '',
        priceType: t.price_type ?? 'lesson',
        format: t.online && t.in_person ? 'both' : t.in_person ? 'in-person' : 'online',
        area: t.area ?? '', level: t.grades ?? '',
      } : {} }
      await saveFlow(telegramId, String(profile.id), 'ad', 'title', adData)
      await promptAdStep(chatId, telegramId, am, 'title', adData, profile); return true
    }
    if (data === 'm:myads') {
      if (!hasRole(profile, 'teacher')) {
        await send(token, chatId, L(am, 'Course ads are for teachers. Add the Teacher role first:', 'ማስታወቂያዎች ለሙምህራን ናቸው። መጀመሪያ የመምህር ሚና ይጨምሩ:'),
          kb([[cb(L(am, '➕ Add Teacher role', '➕ የመምህር ሚና ጨምር'), 'role:add:teacher:postad')], [cb('⬅ Menu', 'm:menu')]]))
        return true
      }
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
      if (!hasRole(profile, 'teacher')) { await send(token, chatId, L(am, 'Only teachers manage ads. See /roles.', 'መምህራን ብቻ ማስታወቂያዎችን ያስተዳድራሉ። /roles ይመልከቱ።')); return true }
      const [, adId, status] = data.split(':')
      const { error } = await admin.rpc('bot_set_ad_status', { p_actor: profile.id, p_ad: adId, p_status: status })
      await send(token, chatId, error ? `⚠️ ${error.message}` : '✅', kb([[cb('🪪 My ads', 'm:myads')]])); return true
    }
    if (data === 'm:children') {
      if (!hasRole(profile, 'parent')) {
        await send(token, chatId, L(am, 'Children are for parents. Add the Parent role first:', 'ልጆች ለወላጆች ናቸው። መጀመሪያ የወላጅ ሚና ይጨምሩ:'),
          kb([[cb(L(am, '➕ Add Parent role', '➕ የወላጅ ሚና ጨምር'), 'role:add:parent:children')], [cb('⬅ Menu', 'm:menu')]]))
        return true
      }
      const { data: list } = await admin.from('children').select('*').eq('parent_id', profile.id)
      const rowsList = (list as Rec[] | null) ?? []
      await send(token, chatId, rowsList.length
        ? rowsList.map((k) => `👧 ${esc(k.name)} · ${esc(k.grade)}`).join('\n')
        : L(am, 'No children added yet.', 'ገና ልጆች አልተጨመሩም።'),
        kb([[cb('➕ Add child', 'm:addchild')], [cb('Menu', 'm:menu')]])); return true
    }
    if (data === 'm:addchild') {
      if (!hasRole(profile, 'parent')) {
        await send(token, chatId, L(am, 'Only parents add children. Add the Parent role first:', 'ወላጆች ብቻ ልጆችን ይጨምራሉ። መጀመሪያ የወላጅ ሚና ይጨምሩ:'),
          kb([[cb(L(am, '➕ Add Parent role', '➕ የወላጅ ሚና ጨምር'), 'role:add:parent:children')], [cb('⬅ Menu', 'm:menu')]]))
        return true
      }
      await saveFlow(telegramId, String(profile.id), 'child', 'name', {})
      await promptSimpleStep(chatId, telegramId, am, 'child', 'name', {}, profile); return true
    }
    if (data === 'm:profile') {
      let extra = ''
      if (hasRole(profile, 'teacher') && String(profile.role) !== 'owner') {
        const t = await teacherRow(String(profile.id))
        if (t) extra = `\n${esc(t.name)} · ${money(t.price_etb, t.price_type)} · ${esc(t.area)}\nVerification: ${t.verification_status}`
      }
      await send(token, chatId,
        `👤 ${esc(profile.name)}\n${L(am, 'Roles', 'ሚናዎች')}: ${heldRolesText(am, profile)}${extra}\nTelegram: @${esc((profile as Rec).telegram_username ?? '')}`,
        kb([
          [cb(L(am, '✏️ Change name', '✏️ ስም ቀይር'), 'm:editname'), cb(L(am, '📞 Phone', '📞 ስልክ'), 'm:editphone')],
          [cb(L(am, '🎨 Profile image', '🎨 የመገለጫ ምስል'), 'm:avatar')],
          ...(hasRole(profile, 'teacher') && String(profile.role) !== 'owner' ? [[cb('✅ /verify', 'verify_start'), cb('/status', 'm:status')]] : []),
          [cb(L(am, '🔀 My roles (/roles)', '🔀 ሚናዎቼ (/roles)'), 'm:roles'), cb('Menu', 'm:menu')],
        ])); return true
    }
    if (data === 'm:editname') {
      await saveFlow(telegramId, String(profile.id), 'profile', 'name', {})
      await promptSimpleStep(chatId, telegramId, am, 'profile', 'name', {}, profile); return true
    }
    if (data === 'm:editphone') {
      await saveFlow(telegramId, String(profile.id), 'profile', 'phone', {})
      await promptSimpleStep(chatId, telegramId, am, 'profile', 'phone', {}, profile); return true
    }
    if (data === 'm:status') { await sendStatus(chatId, telegramId, am); return true }
    if (data === 'm:attendance') {
      if (!hasRole(profile, 'learner', 'parent')) {
        await send(token, chatId, L(am, 'Attendance code entry is for students/parents. See /roles to add a role.', 'የመገኘት ኮድ ለተማሪዎች/ወላጆች ነው። ሚና ለመጨመር /roles ይመልከቱ።'))
        return true
      }
      await saveFlow(telegramId, String(profile.id), 'attendance', 'code', {})
      await promptSimpleStep(chatId, telegramId, am, 'attendance', 'code', {}, profile); return true
    }
    if (data.startsWith('attopen:')) {
      if (!hasRole(profile, 'teacher')) { await send(token, chatId, L(am, 'Only the teacher opens the attendance code. See /roles.', 'መምህሩ ብቻ የመገኘት ኮድ ይከፍታል። /roles ይመልከቱ።')); return true }
      const { data: rows, error } = await admin.rpc('bot_create_checkin', { p_actor: profile.id, p_booking: data.slice(8) })
      const row = Array.isArray(rows) ? rows[0] : rows
      await send(token, chatId, error ? `⚠️ ${error.message}`
        : L(am, `🔢 Attendance code: ${row.code}\nGive it to your student. It expires in 3 hours. Then confirm Present in My lessons.`,
            `🔢 የመገኘት ኮድ: ${row.code}\nለተማሪዎ ይስጡት።`),
        kb([[cb('🎓 My lessons', 'm:lessons')], [cb('Menu', 'm:menu')]])); return true
    }
    // Admin
    const staff = isStaff(profile)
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
      const reasonData: Rec = { bookingId: data.slice(7) }
      await saveFlow(telegramId, String(profile.id), 'admin_pay', 'reason', reasonData)
      await promptSimpleStep(chatId, telegramId, am, 'admin_pay', 'reason', reasonData, profile); return true
    }
    if (data === 'm:adminteachers' && staff) {
      const { data: list } = await admin.from('teachers').select('*').eq('verification_status', 'pending').order('verification_submitted_at').limit(10)
      const rowsList = (list as Rec[] | null) ?? []
      if (!rowsList.length) { await send(token, chatId, '✅ No teachers waiting verification.', kb([[cb('Menu', 'm:menu')]])); return true }
      for (const t of rowsList) {
        const docs = await ownDocuments(String(t.user_id))
        await send(token, chatId,
          `🪪 ${esc(t.name)}\n📚 ${shortList(t.subjects)} · ${shortList(t.grades)}\n📍 ${esc(t.area)} · ${money(t.price_etb, t.price_type)}\nDocuments: ${docs.map((d) => d.doc_type).join(', ') || 'none'}\n${esc(t.bio)}\n⚠️ View ID/CV in Admin → Teachers before approving.`,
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
      const reasonData: Rec = { teacherId: data.slice(5) }
      await saveFlow(telegramId, String(profile.id), 'admin_teacher', 'reason', reasonData)
      await promptSimpleStep(chatId, telegramId, am, 'admin_teacher', 'reason', reasonData, profile); return true
    }
    if (data === 'm:announce' && staff) {
      await saveFlow(telegramId, String(profile.id), 'announce', 'text', {})
      await promptSimpleStep(chatId, telegramId, am, 'announce', 'text', {}, profile); return true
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
    const showVerify = !profile || hasRole(profile, 'teacher', 'learner', 'parent')
    await send(token, chatId, am ? page.am : page.en, appButtons(page.path, am, true, showVerify))
  }


  async function ownerAsList(chatId:number,telegramId:number,am:boolean){
    const me=await profileFor(telegramId)
    if(!me||String(me.role)!=='owner'){await send(token,chatId,'Owner only.');return}
    const {data}=await admin.from('profiles').select('id,name,role,additional_roles').neq('role','owner').eq('is_disabled',false).order('created_at',{ascending:false}).limit(20)
    const rows=(data??[]).map((u:Rec)=>[cb(`👁 ${esc(u.name)} (${esc(u.role)})`,`as:${u.id}`)])
    rows.push([cb('⬅ Menu','m:menu')])
    await send(token,chatId,'👑 Sign in as (owner only, audit logged):',kb(rows))
  }
  async function ownerAsPick(chatId:number,telegramId:number,targetId:string){
    const me=await profileFor(telegramId)
    if(!me||String(me.role)!=='owner'){await send(token,chatId,'Owner only.');return}
    const {data:u}=await admin.from('profiles').select('id,name,role,additional_roles').eq('id',targetId).maybeSingle()
    if(!u||String(u.role)==='owner'){await send(token,chatId,'Cannot sign in as owner.');return}
    await admin.from('admin_audit_log').insert({actor_id:me.id,action:'impersonation_started',target_id:targetId,detail:{via:'bot'}})
    await send(token,chatId,`👁 Viewing as ${esc(u.name)} (${esc(u.role)})\nOpen Mini App → Admin → Users → Sign in as for full account. Payment/verification decisions blocked while viewing.`,
      kb([[{text:'🌐 Open Admin Users',web_app:{url:SITE+'/admin/users'}}],[cb('❌ Exit viewing','asexit')]]))
  }

  async function runCommand(
    chatId: number,
    telegramId: number,
    am: boolean,
    command: string,
    tgUser?: Rec
  ) {
    if (command === 'cancel') {
      await clearSession(telegramId)
      await send(token, chatId, L(am, 'Cancelled. Send /verify to start again, or /start for Abqi.', 'ተሰርዟል። እንደገና ለመጀመር /verify ይላኩ።'))
      return
    }
    const gated = ['start','menu','teachers','ads','bookings','lessons','help','verify','status','postad','myads','requests','profile','attendance','admin','announce','register','roles','avatar','as']
    if (!gated.includes(command)) command = 'menu'
    if (!(await gateOrPrompt(chatId, telegramId, am, command))) return
    const lang = await langFor(telegramId, am)
    if (command === 'start' || command === 'menu') {
      // Persistent bottom keyboard (text-input area). Sent as its own
      // short message: a message cannot carry both the inline menu
      // buttons and a reply keyboard. It then stays at the bottom.
      await send(token, chatId,
        L(lang, '⬇️ Menu buttons are at the bottom, beside where you type.',
                '⬇️ የሜኑ አዝራሮች ከታች፣ በሚጽፉበት ቦታ አጠገብ ናቸው።'),
        bottomKeyboard(lang))
    }
    if (command === 'avatar') return showAvatarPicker(chatId, telegramId, lang)
    if (command === 'as') return ownerAsList(chatId, telegramId, lang)
    if (command === 'start') {
      const prof = await profileFor(telegramId)
      if (prof && (await ensureDefaultAvatar(prof))) {
        await send(token, chatId, L(lang, '🎨 We gave you a default profile image — keep it or pick another:', '🎨 ነባሪ የመገለጫ ምስል ሰጥተናል — ይምረጡ:'))
        return showAvatarPicker(chatId, telegramId, lang)
      }
    }
    if (command === 'verify') return startVerify(chatId, telegramId, lang)
    if (command === 'status') return sendStatus(chatId, telegramId, lang)
    const map: Record<string,string> = {start:'m:menu',menu:'m:menu',teachers:'m:teachers:0',ads:'m:ads:0',bookings:'m:bookings',lessons:'m:lessons',postad:'m:postad',myads:'m:myads',requests:'m:requests',profile:'m:profile',avatar:'m:avatar',attendance:'m:attendance',admin:'m:adminpay',announce:'m:announce',register:'m:register',roles:'m:roles'}
    if (command === 'help') {
      await send(token, chatId, lang ? 'እገዛ: 0995270894 · /menu · /register · /roles · መምህራን /verify /status' : 'Help: call 0995270894 · /menu for all Abqi in the bot · /register · /roles · Teachers /verify /status',
        kb([[cb('🎓 Menu','m:menu')],[{text:'🌐 Mini App',web_app:{url:SITE+'/help-center'}}]]))
      return
    }
    await handleNativeCallback(chatId, telegramId, lang, map[command] ?? 'm:menu', undefined, tgUser)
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
          await runCommand(cbChat.id, from.id, am, command, from)
        } else {
          await sendGatePrompt(cbChat.id, am, command, gate === 'unknown')
        }
      } else if (data.startsWith('as:')) {
        await ownerAsPick(cbChat.id, from.id, data.slice(3))
      } else if (data === 'asexit') {
        const me=await profileFor(from.id); if(me&&String(me.role)==='owner') await admin.from('admin_audit_log').insert({actor_id:me.id,action:'impersonation_ended',target_id:me.id,detail:{via:'bot'}}); await mainMenu(cbChat.id, from.id, am)
      } else if (data === 'verify_start') {
        await runCommand(cbChat.id, from.id, am, 'verify', from)
      } else {
        // Native platform: group gate first for every action.
        if (await gateOrPrompt(cbChat.id, from.id, am, 'menu')) {
          const handled = await handleNativeCallback(cbChat.id, from.id, am, data, Number(cbMessage?.message_id ?? 0) || undefined, from)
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
      if (['verify', 'status', 'register', 'roles'].includes(command)) {
        await send(
          token,
          Number(chat.id),
          command === 'register' || command === 'roles'
            ? `Open @${BOT_USERNAME} in private chat and send /${command} — your account and roles are private there.`
            : `Teachers: open @${BOT_USERNAME} in private chat and send /verify — documents stay private there.`,
          {
            inline_keyboard: [
              [{ text: 'Open @Abqibot', url: `https://t.me/${BOT_USERNAME}?start=${command}` }],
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
    // /start verify|register|roles deep links from the group.
    const payload = text.split(/\s+/)[1]?.toLowerCase()
    await runCommand(
      Number(chat.id),
      from.id,
      am,
      command === 'start' && payload && ['verify', 'register', 'roles'].includes(payload)
        ? payload
        : command,
      from
    )
    return new Response('ok')
  }

  const bottomCommand = BOTTOM_BUTTON_COMMANDS[text]
  if (bottomCommand) {
    // Bottom-keyboard tap = same as the slash command. Like a slash
    // command it leaves any in-progress flow (documents/answers already
    // saved stay saved; /verify resumes at the first missing step).
    await clearSession(from.id)
    await runCommand(Number(chat.id), from.id, am, bottomCommand, from)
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
    await runCommand(Number(chat.id), from.id, am, 'menu', from)
  }
  return new Response('ok')
})
