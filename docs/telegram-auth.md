# Telegram-only auth

Abqi sign-in uses the **official Telegram Login Widget** — no email, no
password, no verification code, no 2-step.

## How it works

1. `/sign-in` and `/sign-up` (role choice: Learner/Parent/Teacher) load
   `https://telegram.org/js/telegram-widget.js?22` with
   `data-telegram-login=<VITE_TELEGRAM_BOT_USERNAME>`.
2. Telegram returns a signed payload (`id`, `first_name`, `auth_date`,
   `hash`, …) to the page.
3. The page sends it to the Supabase Edge Function `telegram-auth`, which
   verifies the HMAC (`secret = SHA256(bot_token)`, constant-time compare,
   `auth_date` ≤ 5 minutes old), finds/creates the Supabase user
   (`tg<telegram_id>@telegram.abqi.org.et` — internal identifier only, never
   shown, no mail ever sent), links `profiles.telegram_id`, and applies the
   chosen role **only for new profiles**.
4. The function returns a one-time `token_hash` from
   `admin.generateLink({ type: 'magiclink' })` (generates a link, sends no
   email). The browser exchanges it with
   `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })` for a real
   Supabase session. This is safer than minting a custom JWT: sessions keep
   Supabase refresh/revocation and `auth.uid()`/RLS behaviour, and no
   long-lived signing key lives in the function.

Legacy `/forgot-password` and `/otp` pages explain that passwords/codes are
retired and link to Telegram sign-in.

## One-time setup (owner)

1. In Telegram, open **@BotFather** → `/newbot` → name it (e.g. `Abqi`) →
   choose a username ending in `bot` (e.g. `AbqiLoginBot`). BotFather shows
   the **bot token** — treat it like a password; never paste it in chat,
   code, or screenshots.
2. Still in @BotFather: `/setdomain` → pick the bot → send `abqi.org.et`.
   (The widget only works on that domain. Note: this means the button will
   not complete login on `*.vercel.app` preview URLs or localhost — test
   login on https://abqi.org.et / https://www.abqi.org.et after deploy.
   `/setdomain` accepts one domain; `abqi.org.et` covers the apex and,
   per Telegram, its subdomains including `www`.)
3. Give the bot **username** (public) for Vercel env and the **token**
   (secret) through secure entry for the Supabase Edge secret.

## Deploy order (after merge)

```bash
# 1. Database: add profiles.telegram_id etc. (idempotent)
supabase link --project-ref kowdvhqbrgpjoslaulhx
supabase db push

# 2. Edge Function secret + deploy (verify_jwt=false in supabase/config.toml)
supabase secrets set TELEGRAM_BOT_TOKEN=<from secure entry>
supabase functions deploy telegram-auth

# 3. Frontend env in Vercel (project abqi), then redeploy production
#    VITE_TELEGRAM_BOT_USERNAME=<bot username without @>
#    VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (already set)
#    Remove VITE_API_BASE_URL (Plesk API no longer used).
```

Do not put `TELEGRAM_BOT_TOKEN` in Vercel or any `VITE_*` variable — it
would be shipped to every browser.

## Test plan

- Unit: `src/lib/telegram-verify.test.ts` (known-answer HMAC vector, tamper,
  wrong token, stale/future `auth_date`), `src/lib/api-auth.test.ts`
  (Edge Function invoke → `verifyOtp`, internal email hidden, email paths
  retired), auth form tests (Telegram-only UI, honest not-configured state).
- Live (after setup, on abqi.org.et): sign up as Learner with Telegram →
  lands signed in; sign out; sign in again → same account, role unchanged
  even if a different role was picked on `/sign-up`; repeat with a second
  Telegram account as Teacher.
