# Telegram bot notifications + Mini App

Last updated: 2026-12-30.

## What is built

- **Queue + log:** every in-app notification also enqueues a Telegram DM in
  `telegram_notification_queue` (pending/sending/sent/failed/blocked/skipped,
  attempts, last_error). Events: booking requested/sent/accepted/declined/
  cancelled/completed, payment pending (staff + payer)/approved/rejected/
  refunded, lesson reminders 24h + 1h, attendance check-in/confirmed/not
  confirmed, ad hidden/approved (incl. teacher verified), new review.
  Amharic when `profiles.preferred_locale = 'am'` (synced on language
  switch), else English. Button: **Open in Abqi** (Mini App web_app deep
  link to the exact page; no website button). Retry with backoff, max 5;
  403 = blocked/not started; 429 respects retry_after.
- **Dispatch:** pg_cron every 5 minutes enqueues reminders and pokes the
  `telegram-notify` Edge Function via pg_net (Vault secret
  `telegram_notify_secret`). Admin: `/admin/telegram` status/test/setup.
- **Mini App:** telegram-web-app.js site-wide; inside Telegram the app
  expands, follows Telegram theme, native back button, auto sign-in with
  server-validated initData (HMAC in `telegram-auth`); new users choose
  Teacher/Student/Parent in place. All pages are the same responsive app.
  Website unchanged.
- **Bot commands:** `telegram-bot-webhook` answers /start /teachers /ads
  /bookings /lessons /help with Mini App buttons (Amharic by language).
- **Group gate first (2026-12-30):** in private chat every command first
  checks @abqiet membership via `getChatMember`. Non-members get a
  Join @abqiet button + "I joined — Recheck" callback; Mini App buttons
  are sent only after membership verifies (owner/admin bypass). If
  membership cannot be verified, no Mini App button is sent.
- **Teacher verification in the bot (2026-12-30):** `/verify` runs a
  conversation (state in `telegram_bot_sessions`, service-role only,
  60-minute expiry, `/cancel`): linked teacher account only, profile
  prompts (name, subjects, grades, area incl. custom address, format,
  price + price type, bio), then ID front/back, selfie holding ID and CV
  as photos/files (PDF/JPG/PNG/WebP, max 10 MB) into the private
  `teacher-documents` bucket + `teacher_documents` (same as web).
  Submitting reaches pending only; admin approves in Admin → Teachers.
  `/status` shows missing/pending/verified/rejected + reason. No document
  URLs are sent in chat.
- **All links open the Mini App (2026-12-30):** private DMs/commands use
  web_app buttons; group posts/welcome/promo/announcements (web_app
  buttons do not work in groups) use t.me/Abqibot?startapp=<slug> URL
  buttons. No abqi.org.et website buttons in Telegram. The only plain
  t.me link left is Join group (@abqiet), which is the group itself.

## Until the owner adds the token

DMs + Mini App auto sign-in need `TELEGRAM_BOT_TOKEN` in Supabase Edge
secrets. Without it in-app notifications work, queue rows wait pending
with `last_error = token_not_configured`, Mini App sign-in falls back to
the normal Telegram login button. Nothing faked as sent. OIDC website
login needs no token.

## Exact owner steps (token never in chat/screenshot/GitHub)

1. Telegram -> @BotFather -> /mybots -> @Abqibot -> API Token -> Revoke
   current token (fresh token, kills the old one pasted in chat). Copy it.
2. Supabase dashboard -> abqi-production -> Edge Functions -> Secrets ->
   add `TELEGRAM_BOT_TOKEN`, paste, save.
3. Open @Abqibot -> Start (every user once; bots cannot DM first).
4. Owner sign-in -> Admin -> Telegram bot -> Set up bot (webhook, Open
   Abqi menu button, commands) -> Send test to me.
5. REQUIRED for group links: BotFather -> /mybots -> @Abqibot -> Bot
   Settings -> Configure Mini App -> URL https://abqi.org.et. This makes
   https://t.me/Abqibot?startapp=<slug> open the Mini App at that page
   (teachers/ads/bookings/lessons/help/admin...; detail pages use an
   encoded p-<base64url> slug the app decodes). Menu Button is set
   automatically in step 4.

## Security

Token only in Edge secrets, never VITE_*/repo/chat. DM text has no
payment references, phones, addresses, location or class links. Opt out:
Settings -> Notifications -> Telegram messages.

## Telegram group @abqiet (added 2026-12-30)

- Bot is a group admin. Users must join https://t.me/abqiet to use
  Abqi: gate default ON, admin toggle in Admin -> Telegram bot,
  owner/admin bypass. Membership verified server-side with
  getChatMember (telegram-auth sign-in, in-app Recheck button, webhook
  join/leave) and cached on profiles. Verified non-members are blocked
  from booking and posting ads (DB guard + blocking join prompt).
  Manual accounts (no Telegram linked) see a join prompt. Until
  TELEGRAM_BOT_TOKEN is added, membership is unknown: join banner only,
  nobody locked out, group posts queue.
- Bot posts to the group automatically: new ad from a verified teacher,
  newly verified teacher (+ their waiting ads), welcome for new group
  members, weekly promo/help. Admin buttons: Test post, Post promo,
  Post + pin welcome, gate/announcement toggles, group status
  (members, bot-is-admin) on /admin/telegram.
- Owner steps: add fresh TELEGRAM_BOT_TOKEN in Supabase Edge secrets
  (never chat) -> Admin -> Telegram bot -> Set up bot -> Test post to
  group. Keep @Abqibot as group admin with Pin Messages allowed.
