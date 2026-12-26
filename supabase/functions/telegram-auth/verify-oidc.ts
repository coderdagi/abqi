/**
 * Official Telegram OIDC id_token verification
 * (https://core.telegram.org/bots/telegram-login).
 * No bot token / client secret needed: Telegram signs id_tokens and
 * publishes public keys at https://oauth.telegram.org/.well-known/jwks.json.
 * We verify signature (RS256/ES256), iss, aud (= bot Client ID), exp/iat.
 */
export interface TelegramOidcUser {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
}

const ISSUER = 'https://oauth.telegram.org'
const JWKS_URL = 'https://oauth.telegram.org/.well-known/jwks.json'
let jwksCache: { keys: JsonWebKey[] & { kid?: string; alg?: string }[]; at: number } | null = null

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')
  const bin = atob(b64)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
function decodeJson(s: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(new TextDecoder().decode(b64urlToBytes(s)))
    return typeof v === 'object' && v !== null ? v : null
  } catch { return null }
}

async function getKeys(): Promise<{ kid?: string; alg?: string }[] & JsonWebKey[]> {
  if (jwksCache && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys
  const res = await fetch(JWKS_URL)
  if (!res.ok) throw new Error('jwks fetch failed')
  const body = (await res.json()) as { keys?: unknown }
  const keys = Array.isArray(body.keys) ? (body.keys as never[]) : []
  jwksCache = { keys, at: Date.now() }
  return keys
}

export async function verifyTelegramIdToken(
  idToken: string,
  clientId: string
): Promise<{ ok: true; user: TelegramOidcUser } | { ok: false; reason: 'invalid' | 'stale' }> {
  const parts = idToken.split('.')
  if (parts.length !== 3) return { ok: false, reason: 'invalid' }
  const header = decodeJson(parts[0])
  const claims = decodeJson(parts[1])
  if (!header || !claims) return { ok: false, reason: 'invalid' }
  const alg = header.alg
  if (alg !== 'RS256' && alg !== 'ES256') return { ok: false, reason: 'invalid' }
  if (claims.iss !== ISSUER || String(claims.aud) !== String(clientId)) {
    return { ok: false, reason: 'invalid' }
  }
  const now = Math.floor(Date.now() / 1000)
  if (typeof claims.exp !== 'number' || claims.exp < now) return { ok: false, reason: 'stale' }
  if (typeof claims.iat !== 'number' || claims.iat > now + 300 || now - claims.iat > 3600) {
    return { ok: false, reason: 'stale' }
  }
  const keys = await getKeys()
  const jwk = keys.find((k) => !header.kid || k.kid === header.kid)
  if (!jwk) return { ok: false, reason: 'invalid' }
  const key = await crypto.subtle.importKey(
    'jwk', jwk,
    alg === 'RS256'
      ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
      : { name: 'ECDSA', namedCurve: 'P-256' },
    false, ['verify']
  )
  const valid = await crypto.subtle.verify(
    alg === 'RS256' ? 'RSASSA-PKCS1-v1_5' : { name: 'ECDSA', hash: 'SHA-256' },
    key, b64urlToBytes(parts[2]) as BufferSource,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`) as BufferSource
  )
  if (!valid) return { ok: false, reason: 'invalid' }
  const id = typeof claims.id === 'number' ? claims.id : Number(claims.id)
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, reason: 'invalid' }
  const name = typeof claims.name === 'string' && claims.name ? claims.name : 'Telegram user'
  const [first, ...rest] = name.split(' ')
  return {
    ok: true,
    user: {
      id,
      first_name: typeof claims.given_name === 'string' && claims.given_name ? claims.given_name : first,
      ...(rest.length ? { last_name: rest.join(' ') } : {}),
      ...(typeof claims.preferred_username === 'string' ? { username: claims.preferred_username } : {}),
      ...(typeof claims.picture === 'string' && claims.picture.startsWith('https://')
        ? { photo_url: claims.picture } : {}),
    },
  }
}
