/**
 * Telegram Mini App initData validation (server-side, bot token secret).
 * Spec: secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token);
 * hash = HMAC_SHA256(key=secret_key, msg=data_check_string) where the
 * check string is all fields except hash, sorted, "key=value" joined by \n.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
import type { TelegramAuthPayload } from './verify.ts'

const MAX_AGE_SECONDS = 3600

async function hmac(key: ArrayBuffer | Uint8Array, msg: string) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(msg))
}

function toHex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function verifyMiniAppInitData(
  initData: string,
  botToken: string
): Promise<
  | { ok: true; user: TelegramAuthPayload; languageCode: string | null }
  | { ok: false; reason: 'invalid' | 'stale' }
> {
  if (!initData || initData.length > 8192) return { ok: false, reason: 'invalid' }
  const params = new URLSearchParams(initData)
  const hash = params.get('hash')
  if (!hash) return { ok: false, reason: 'invalid' }
  params.delete('hash')
  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')
  const secretKey = await hmac(
    new TextEncoder().encode('WebAppData'),
    botToken
  )
  const expected = toHex(await hmac(secretKey, checkString))
  if (expected.length !== hash.length) return { ok: false, reason: 'invalid' }
  let diff = 0
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ hash.charCodeAt(i)
  }
  if (diff !== 0) return { ok: false, reason: 'invalid' }

  const authDate = Number(params.get('auth_date'))
  if (!Number.isFinite(authDate)) return { ok: false, reason: 'invalid' }
  if (Math.abs(Date.now() / 1000 - authDate) > MAX_AGE_SECONDS) {
    return { ok: false, reason: 'stale' }
  }
  let user: Record<string, unknown>
  try {
    user = JSON.parse(params.get('user') ?? '{}')
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (typeof user.id !== 'number' || typeof user.first_name !== 'string') {
    return { ok: false, reason: 'invalid' }
  }
  return {
    ok: true,
    languageCode:
      typeof user.language_code === 'string' ? user.language_code : null,
    user: {
      id: user.id,
      first_name: user.first_name.slice(0, 128),
      ...(typeof user.last_name === 'string'
        ? { last_name: user.last_name.slice(0, 128) }
        : {}),
      ...(typeof user.username === 'string'
        ? { username: user.username.slice(0, 64) }
        : {}),
      ...(typeof user.photo_url === 'string' &&
      user.photo_url.startsWith('https://')
        ? { photo_url: user.photo_url.slice(0, 512) }
        : {}),
      auth_date: authDate,
      hash: '',
    },
  }
}
