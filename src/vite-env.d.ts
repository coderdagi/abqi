/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Origin of the Abqi API (no trailing `/api`), e.g. `https://abqi.org.et`.
   * Empty/unset = same origin as the SPA (Plesk deployment; local dev proxy).
   */
  readonly VITE_API_BASE_URL?: string
  /** Legacy Supabase data features only — auth does not use these. */
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
