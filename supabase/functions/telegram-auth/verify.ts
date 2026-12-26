/**
 * Official Telegram Login Widget verification.
 * Docs: https://core.telegram.org/widgets/login-legacy
 *
 * Pure WebCrypto code (no Deno/Node APIs) so the same module is unit-tested
 * from the frontend test suite and run by the Edge Function.
 */

export interface TelegramAuthPayload {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
  auth_date: number
  hash: string
}

export const TELEGRAM_AUTH_MAX_AGE_SECONDS = 300 // 5 minutes
export const TELEGRAM_AUTH_MAX_FUTURE_SKEW_SECONDS = 60

const encoder = new TextEncoder()

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Sorted `key=value` lines for every field except `hash`. */
export function telegramDataCheckString(
  payload: Record<string, unknown>
): string {
  return Object.keys(payload)
    .filter((key) => key !== 'hash' && payload[key] !== undefined)
    .sort()
    .map((key) => `${key}=${String(payload[key])}`)
    .join('\n')
}

/** Constant-time hex comparison (lengths are public: SHA-256 hex = 64). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export type TelegramVerifyResult =
  | { ok: true }
  | { ok: false; reason: 'stale' | 'bad_hash' | 'malformed' }

/**
 * Verify a widget payload against the bot token.
 * secret = SHA256(bot_token) (raw bytes); expected = HMAC-SHA256(secret,
 * data-check-string) as hex. `nowSeconds` is injectable for tests.
 */
export async function verifyTelegramAuth(
  payload: TelegramAuthPayload,
  botToken: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<TelegramVerifyResult> {
  if (
    !botToken ||
    !Number.isSafeInteger(payload.id) ||
    payload.id <= 0 ||
    !Number.isSafeInteger(payload.auth_date) ||
    typeof payload.hash !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(payload.hash)
  ) {
    return { ok: false, reason: 'malformed' }
  }

  const age = nowSeconds - payload.auth_date
  if (
    age > TELEGRAM_AUTH_MAX_AGE_SECONDS ||
    age < -TELEGRAM_AUTH_MAX_FUTURE_SKEW_SECONDS
  ) {
    return { ok: false, reason: 'stale' }
  }

  const secret = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(botToken)
  )
  const key = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(
      telegramDataCheckString(payload as unknown as Record<string, unknown>)
    )
  )
  const expected = toHex(signature)
  return timingSafeEqualHex(expected, payload.hash.toLowerCase())
    ? { ok: true }
    : { ok: false, reason: 'bad_hash' }
}
