import { describe, expect, it } from 'vitest'
import {
  telegramDataCheckString,
  verifyTelegramAuth,
  type TelegramAuthPayload,
} from '../../supabase/functions/telegram-auth/verify'

// Fake bot token (example shape only — never a real credential).
const FAKE_BOT_TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11'
const AUTH_DATE = 1760000000

// Vector computed independently (Python hashlib/hmac):
//   check = "auth_date=1760000000\nfirst_name=Hana\nid=424242\n
//            last_name=Mekonnen\nphoto_url=https://t.me/i/userpic/320/hana.jpg\n
//            username=hana_m"
//   secret = SHA256(FAKE_BOT_TOKEN); hash = HMAC-SHA256(secret, check)
const VALID: TelegramAuthPayload = {
  id: 424242,
  first_name: 'Hana',
  last_name: 'Mekonnen',
  username: 'hana_m',
  photo_url: 'https://t.me/i/userpic/320/hana.jpg',
  auth_date: AUTH_DATE,
  hash: '1dcc26ee293bb93b91b7ccea3fb9a2bbf7445d66841564550c2a28833c027fe7',
}

describe('verifyTelegramAuth', () => {
  it('builds the sorted data-check-string without hash', () => {
    expect(
      telegramDataCheckString(VALID as unknown as Record<string, unknown>)
    ).toBe(
      [
        'auth_date=1760000000',
        'first_name=Hana',
        'id=424242',
        'last_name=Mekonnen',
        'photo_url=https://t.me/i/userpic/320/hana.jpg',
        'username=hana_m',
      ].join('\n')
    )
  })

  it('accepts a valid, fresh payload', async () => {
    await expect(
      verifyTelegramAuth(VALID, FAKE_BOT_TOKEN, AUTH_DATE + 60)
    ).resolves.toEqual({ ok: true })
  })

  it('rejects a tampered payload', async () => {
    await expect(
      verifyTelegramAuth(
        { ...VALID, id: 999999 },
        FAKE_BOT_TOKEN,
        AUTH_DATE + 60
      )
    ).resolves.toEqual({ ok: false, reason: 'bad_hash' })
  })

  it('rejects the wrong bot token', async () => {
    await expect(
      verifyTelegramAuth(VALID, '999999:not-the-bot-token', AUTH_DATE + 60)
    ).resolves.toEqual({ ok: false, reason: 'bad_hash' })
  })

  it('rejects a stale auth_date (replay)', async () => {
    await expect(
      verifyTelegramAuth(VALID, FAKE_BOT_TOKEN, AUTH_DATE + 301)
    ).resolves.toEqual({ ok: false, reason: 'stale' })
  })

  it('rejects an auth_date too far in the future', async () => {
    await expect(
      verifyTelegramAuth(VALID, FAKE_BOT_TOKEN, AUTH_DATE - 3600)
    ).resolves.toEqual({ ok: false, reason: 'stale' })
  })

  it('rejects a malformed hash', async () => {
    await expect(
      verifyTelegramAuth({ ...VALID, hash: 'xyz' }, FAKE_BOT_TOKEN, AUTH_DATE)
    ).resolves.toEqual({ ok: false, reason: 'malformed' })
  })
})
