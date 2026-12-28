# Telegram push notifications — status and how to enable

Last checked: 2026-12-28.

## Honest status today

- **Telegram push is NOT working and is NOT configured.** Do not tell users
  they will get Telegram messages from Abqi yet.
- Bot: `@Abqibot`. Telegram OIDC login works (public Client ID
  `9059013226`); login needs no bot token and is unaffected by this.
- The bot token stored in Muse's secure connector was re-checked with
  Telegram `getMe` on 2026-12-28 and returned **HTTP 404** — Telegram does
  not recognise it (revoked or wrong). It cannot be read back or copied
  into Supabase even if it were valid.
- Supabase project `abqi-production` has **no `TELEGRAM_BOT_TOKEN` secret**
  and no push Edge Function (live functions are `admin-create-user`,
  `send-email`, `telegram-auth`, …).
- **In-app notifications work:** `public.notifications` exists live in
  production (verified 2026-12-28 by SQL: table present), with
  trigger-created rows on booking / payment status changes.
- **Telegram id is stored:** `profiles.telegram_id` exists live
  (verified 2026-12-28 by SQL), set server-side from the verified OIDC
  claim at login. So push only needs the bot token secret + sender
  function below; no schema change for the id itself.

## Exact steps for the owner to enable push later

Never paste the bot token in chat, a screenshot, GitHub, or Vercel env.
It goes in exactly one place: the Supabase secret in step 2.

1. **Create a fresh bot token in BotFather** (Telegram app):
   open `@BotFather` → `/mybots` → `@Abqibot` → **API Token** →
   **Revoke current token** (this creates a new one and kills the old).
   Copy the new token. Keep it off-screen in screenshots.
   Note: revoking the bot token does not break Telegram OIDC login,
   which uses the separate Client ID/secret.
2. **Store it as a Supabase Edge secret:** Supabase dashboard →
   project `abqi-production` → **Edge Functions → Secrets** →
   add name `TELEGRAM_BOT_TOKEN`, paste the token as the value, save.
   (Optional, only if you want Muse to re-verify with `getMe`: also enter
   it through Muse's secure connector card when asked — Muse cannot
   copy it from there into Supabase, so step 2 is still required.)
3. **Tell Muse "token is in Supabase"** (do not send the token). Then the
   build below can be finished and tested.
4. **Each user must start the bot first:** a Telegram bot cannot message
   someone who has never opened a chat with it. Users tap
   `https://t.me/Abqibot` → **Start** once. Until then sends fail with
   403 and must be recorded as "not reachable", not retried forever.
   Add this link in Settings → Notifications next to the opt-in toggle.

## Implementation design (build after step 2, not before)

1. **Schema migration** (idempotent, staging first):
   - `profiles.telegram_id` already exists live — no change needed.
   - `profiles.telegram_push_opt_in boolean not null default false` —
     user toggle in Settings → Notifications; default off.
   - `notifications.telegram_status text` (`pending|sent|skipped|failed|blocked`)
     + `telegram_sent_at timestamptz` for audit/retry, no message copies.
2. **Trigger path:** Supabase Database Webhook (or `pg_net` trigger) on
   `notifications` INSERT → Edge Function `telegram-push`, authenticated
   with a shared webhook secret header. The webhook is async, so a
   Telegram outage can never block or roll back the booking/payment
   transaction that created the notification (**failure isolation**).
3. **Edge Function `telegram-push`:**
   - Read `TELEGRAM_BOT_TOKEN` from `Deno.env`; if absent, mark
     `skipped` and return 200 (honest no-op, never fake "sent").
   - Load profile; skip unless `telegram_id` set **and** opt-in true.
   - `POST https://api.telegram.org/bot<token>/sendMessage` with
     `chat_id = telegram_id`, short text (title + one line + link to
     `https://abqi.org.et` + the notification's internal path). No
     payment amounts, phone numbers, or safety-report details in the
     Telegram text — details stay behind login.
   - Handle results: 200 → `sent`; 403 (bot blocked / never started) →
     `blocked`, stop retrying that user until they re-opt-in; 429 →
     respect `retry_after`, queue one retry; other errors → `failed`
     with error code logged (never the token or full payload).
   - Idempotency: only send when `telegram_status = 'pending'`, update
     atomically, so webhook redelivery cannot double-send.
4. **UI honesty:** Settings toggle labelled "Telegram messages" with the
   Start-the-bot link; if the secret/function is not live, hide or
   disable the toggle with "not available yet" — no demo toggle.
5. **Test ladder before claiming it works:** (a) `getMe` 200 with the new
   token via a server-side check that prints only bot id/username;
   (b) owner starts `@Abqibot`, opts in, triggers a real notification,
   message arrives; (c) a user who never started the bot gets `blocked`,
   in-app row still created; (d) opt-out user gets nothing; (e) revoke
   test token path returns honest `skipped/failed`, bookings unaffected.

## What not to do

- Do not reuse the token previously pasted in chat or the one that fails
  `getMe` with 404.
- Do not put the token in `VITE_*` env vars (shipped to browsers), the
  repo, or client code. Server secret only.
- Do not promise push in promotion until the test ladder passes live.
