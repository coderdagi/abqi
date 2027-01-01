# Native push notifications (Expo Android app)

How it works, end to end:

1. The app (`et.org.abqi.app`, expo-notifications) asks for notification
   permission after sign-in, gets an Expo push token, and registers it
   with the `register_push_token` RPC into `public.push_tokens`
   (migration `20270101120000_push_notifications.sql`). Signing out
   unregisters the device. Users can opt out with
   `profiles.push_notifications = false`.
2. Every `public.notify_user(...)` call — the same one that writes the
   in-app notification and enqueues the Telegram DM — also enqueues a
   row in `public.push_notification_queue` (`skipped` with a clear
   `last_error` when the user has no device or opted out).
3. pg_cron (`abqi-push-notifications`, every minute, only when rows are
   due) pokes the `push-notify` Edge Function via pg_net with the same
   Vault shared secret telegram-notify uses. No new secret setup.
4. `push-notify` claims due rows, sends through the Expo Push API
   (`https://exp.host/--/api/v2/push/send`), stores the Expo tickets,
   disables tokens Expo reports as `DeviceNotRegistered`, and retries
   transient failures with backoff (max 5 attempts).
5. Tapping a notification opens the app at the notification's link
   (e.g. `/bookings`, `/messages`); unknown links open Home.

Staff actions on the Edge Function: `status` (device count, queue
counts, recent log) and `test` (test push to your own devices).

## Owner setup still required before pushes reach phones

The server side above is complete, but Android push delivery needs two
accounts only the owner can create. Until both are done, the app cannot
obtain a push token and queue rows stay `skipped/no_push_token` — in-app
and Telegram notifications keep working.

1. **Expo project** — create a free account at https://expo.dev, then in
   the app folder run `npx eas init` (or create the project in the Expo
   dashboard). Put the generated project ID in `app.json` at
   `expo.extra.eas.projectId`. The app reads it from there; without it,
   token registration is skipped gracefully.
2. **Firebase / FCM** — create a Firebase project at
   https://console.firebase.google.com, add an Android app with package
   `et.org.abqi.app`, download `google-services.json`, place it in the
   app folder, and set `expo.android.googleServicesFile` to
   `./google-services.json` in `app.json`. Then upload the FCM V1
   service-account key to Expo: Expo dashboard → project → Credentials →
   Android → FCM V1 service account key (Firebase console → Project
   settings → Service accounts → Generate new private key). Never commit
   that key to this repo or paste it in chat.
3. **Rebuild the app** after steps 1–2 (new APK/AAB): the
   `google-services.json` and project ID are baked in at build time, so
   an already-installed build cannot start receiving pushes.

Optional: if the Expo project enables enhanced push security, set the
`EXPO_ACCESS_TOKEN` Edge Function secret in Supabase. It is not required
by default.
