/**
 * Lightweight error reporting (Phase 3, P1-10).
 *
 * No new hard dependency: when `VITE_SENTRY_DSN` is set, errors are sent to
 * Sentry's store endpoint with a minimal event payload (message, truncated
 * stack, path only — never query strings, form data, tokens, or other PII).
 * When unset this is a no-op in production and a console log in dev. Swap
 * for @sentry/react later if richer context (breadcrumbs, releases) is
 * wanted; the call sites (`reportError`) stay the same.
 */
import { runtimeConfig } from './runtime-config'

export interface ErrorContext {
  /** Where it happened, e.g. 'error-boundary', 'query', 'mutation'. */
  source?: string
}

function sentryStoreUrl(dsn: string): string | null {
  try {
    const url = new URL(dsn)
    const projectId = url.pathname.replace(/^\//, '')
    if (!url.username || !projectId) return null
    return `${url.protocol}//${url.host}/api/${projectId}/store/?sentry_key=${url.username}&sentry_version=7`
  } catch {
    return null
  }
}

export function reportError(error: unknown, context: ErrorContext = {}): void {
  const message =
    error instanceof Error ? error.message : String(error ?? 'Unknown error')

  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.error('[abqi]', context.source ?? 'error', error)
    return
  }

  const dsn = runtimeConfig.sentryDsn
  if (!dsn) return
  const endpoint = sentryStoreUrl(dsn)
  if (!endpoint) return

  const stack =
    error instanceof Error && error.stack
      ? error.stack.slice(0, 4000)
      : undefined
  const payload = {
    event_id: crypto.randomUUID().replace(/-/g, ''),
    timestamp: new Date().toISOString(),
    platform: 'javascript',
    level: 'error',
    logger: context.source ?? 'abqi-web',
    message: { formatted: message.slice(0, 1000) },
    exception: {
      values: [
        {
          type: error instanceof Error ? error.name : 'Error',
          value: message.slice(0, 1000),
          stacktrace: stack ? { frames: [{ filename: stack }] } : undefined,
        },
      ],
    },
    request: {
      // Path only: query strings can carry emails/tokens (OTP, redirects).
      url: `${window.location.origin}${window.location.pathname}`,
    },
    environment: 'production',
  }

  try {
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => undefined)
  } catch {
    // Reporting must never break the app.
  }
}
