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
  switch), else English. Buttons: **Open in Abqi** (Mini App web_app deep
  link to the exact page) + **Website**. Retry with backoff, max 5 tries;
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
5. Optional: BotFather -> Bot Settings -> Configure Mini App -> URL
   https://abqi.org.et for a t.me/Abqibot/abqi direct link; Menu Button
   is set automatically in step 4.

## Security

Token only in Edge secrets, never VITE_*/repo/chat. DM text has no
payment references, phones, addresses, location or class links. Opt out:
Settings -> Notifications -> Telegram messages.
