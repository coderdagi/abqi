/**
 * Runtime topology — one production story (Phase 3).
 *
 * Production is Vercel (this SPA) + Supabase (auth, Postgres, RLS, storage).
 * The Express app in `server/` is NOT part of the production topology; the
 * few screens that still read from it only work when an operator explicitly
 * points `VITE_API_BASE_URL` at a deployment of it. When it is unset in a
 * production build those screens must show an honest "not configured" state
 * instead of silently rendering seed/demo rows as if they were real.
 *
 * Demo data is opt-in only: `VITE_DEMO_MODE=true` (never set in production)
 * re-enables seed fallbacks and "(preview)" success toasts, and the UI shows
 * a persistent demo banner while it is on.
 */

export interface RuntimeEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
  VITE_API_BASE_URL?: string
  VITE_DEMO_MODE?: string
  VITE_SENTRY_DSN?: string
  DEV?: boolean
  PROD?: boolean
}

export interface RuntimeConfig {
  supabaseConfigured: boolean
  /** Base for the optional Express API, or null when not configured. */
  apiBaseUrl: string | null
  demoMode: boolean
  sentryDsn: string | null
  isProd: boolean
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export function parseRuntimeConfig(env: RuntimeEnv): RuntimeConfig {
  const demoMode = clean(env.VITE_DEMO_MODE)?.toLowerCase() === 'true'
  const configuredApi = clean(env.VITE_API_BASE_URL)?.replace(/\/+$/, '')
  return {
    supabaseConfigured: Boolean(
      clean(env.VITE_SUPABASE_URL) && clean(env.VITE_SUPABASE_ANON_KEY)
    ),
    // In local dev the Vite proxy forwards /api to `pnpm server`. In a
    // production build there is no such proxy (Vercel rewrites /api/* to
    // index.html), so an unset base means "not configured", not "/api".
    apiBaseUrl: configuredApi ?? (env.DEV ? '/api' : null),
    demoMode,
    sentryDsn: clean(env.VITE_SENTRY_DSN),
    isProd: Boolean(env.PROD),
  }
}

export const runtimeConfig: RuntimeConfig = parseRuntimeConfig(
  import.meta.env as RuntimeEnv
)

export const DEMO_MODE = runtimeConfig.demoMode
export const API_BASE_URL = runtimeConfig.apiBaseUrl
export const SUPABASE_CONFIGURED = runtimeConfig.supabaseConfigured

/** Human-readable configuration problems for the boot banner (no values). */
export function configIssues(config: RuntimeConfig = runtimeConfig): string[] {
  const issues: string[] = []
  if (!config.supabaseConfigured) issues.push('supabase')
  return issues
}
