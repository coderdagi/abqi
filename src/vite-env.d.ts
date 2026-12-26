/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL (abqi-production) — auth + database. */
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /**
   * Public Telegram bot username without @ (e.g. AbqiLoginBot).
   * Empty/unset = Telegram login shows a not-configured state.
   * The bot token is a server secret and never belongs here.
   */
  readonly VITE_TELEGRAM_BOT_USERNAME?: string
  readonly VITE_TELEGRAM_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
