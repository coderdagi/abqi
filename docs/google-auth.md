# Google sign-in — setup (owner steps, one time)

Google sign-in works **alongside** Telegram and the admin-given
username/password, on the website, in the Telegram Mini App (opens the
device browser — Google blocks embedded WebViews) and in the Expo
Android app (`abqi://auth-callback`).

The code is already deployed but **hidden** until you finish the steps
below. The Google Client ID and Client Secret go **only** into the
Supabase dashboard — never into chat, never into Vercel, never into the
repo.

## How accounts behave

- **New Google user** → account is created with no role yet, then they
  must choose Teacher / Student / Parent (can pick more than one)
  before using Abqi. No silent default.
- **Same verified email** as an existing Abqi account → Supabase links
  Google to that same account automatically. Same roles, same bookings.
- **Existing Telegram/manual account** (different email) → sign in with
  Telegram/username first, then **Settings → Account → Link Google**.
  Same account, no duplicate. The owner links Google the same way —
  there is still exactly one owner account, never a second one.
- **Google first, Telegram later** → Settings → Account → Link
  Telegram, or sign in inside the Mini App while the Google session is
  active. If that Telegram account already belongs to a different Abqi
  account, linking is refused with a clear message (accounts are never
  silently merged).

## Step 1 — Google Cloud: create the OAuth client

1. Open https://console.cloud.google.com/apis/credentials and sign in
   with the Google account that should own Abqi sign-in.
2. Pick or create a project (top bar), e.g. **Abqi**.
3. If asked, configure the **OAuth consent screen**
   (https://console.cloud.google.com/apis/credentials/consent):
   - User type: **External**
   - App name: **Abqi**
   - Support email: your email
   - App domain: `abqi.org.et`
   - Developer contact: your email
   - Save, then **Publish app** (no Google verification needed for
     basic email/profile sign-in).
4. Back on **Credentials** → **Create credentials** →
   **OAuth client ID** → Application type: **Web application**,
   Name: `Abqi Supabase`.
5. **Authorized JavaScript origins** — add:
   - `https://abqi.org.et`
   - `https://www.abqi.org.et`
6. **Authorized redirect URIs** — add exactly this one (Supabase
   receives the Google reply, then sends the user back to Abqi):
   - `https://kowdvhqbrgpjoslaulhx.supabase.co/auth/v1/callback`
7. **Create**. Google shows a **Client ID** and **Client secret**.
   Keep that tab open for Step 2. Do not send them in chat.

## Step 2 — Supabase: enable the Google provider

1. Open the Google provider settings for project `abqi-production`:
   https://supabase.com/dashboard/project/kowdvhqbrgpjoslaulhx/auth/providers
2. Open **Google**, turn **Enable Sign in with Google** ON.
3. Paste the **Client ID** and **Client Secret** from Step 1.
   (Skip "Nonce check" stays OFF. No extra client IDs needed — the
   Expo app uses the same web OAuth flow with a deep-link return.)
4. **Save**.

## Step 3 — Supabase: sign-ups, linking and redirect URLs

1. Open https://supabase.com/dashboard/project/kowdvhqbrgpjoslaulhx/auth/providers
   and under **User Signups** turn **Allow new users to sign up** ON.
   (It is OFF today, which blocks brand-new Google users. Turning it
   on does not add an email sign-up form to Abqi — new accounts still
   choose Teacher/Student/Parent first, and admin/owner can never be
   self-granted.)
2. Open https://supabase.com/dashboard/project/kowdvhqbrgpjoslaulhx/auth/settings
   and under **Security and Protection** turn **Enable Manual
   Linking** ON (lets existing Telegram/manual accounts link Google).
3. Open https://supabase.com/dashboard/project/kowdvhqbrgpjoslaulhx/auth/url-configuration
   - **Site URL**: `https://abqi.org.et` (already set)
   - **Redirect URLs** — make sure these are in the list:
     - `https://abqi.org.et/sign-in`
     - `https://abqi.org.et/**`
     - `https://www.abqi.org.et/**`
     - `abqi://auth-callback`  ← Expo Android app return

## Step 4 — Vercel: show the Google button

1. Open the Vercel project **abqi** → **Settings** →
   **Environment Variables**:
   https://vercel.com/dashboard (open project `abqi`)
2. Add:
   - `VITE_GOOGLE_ENABLED` = `true`
   - (optional) `VITE_GOOGLE_REDIRECT_URL` = `https://abqi.org.et/sign-in`
     — only needed if the site ever moves; leave unset otherwise.
3. **Redeploy** the latest production deployment (Deployments → ⋯ →
   Redeploy) so the new variable is baked in.
4. For the Expo app, set `EXPO_PUBLIC_GOOGLE_ENABLED=true` before the
   next APK build (see the Expo app README/config) — the button stays
   hidden in builds made before Google is enabled.

## Step 5 — Test (2 minutes)

1. Open https://abqi.org.et/sign-in in a private window →
   **Continue with Google** → pick a Google account that has never
   used Abqi → you must land on the Teacher/Student/Parent choice.
2. Sign out, sign in with Telegram as the owner →
   **Settings → Account → Link Google** → finish Google → it must say
   Google is **Linked** on the same owner account.
3. Sign out → **Continue with Google** with that same Google account →
   you must land in the same owner account (no second account).

If Google shows `redirect_uri_mismatch`, the URI in Step 1.6 is not
exact. If Abqi says "not switched on yet", re-check Steps 2–4.
