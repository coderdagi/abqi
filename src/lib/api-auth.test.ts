import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiAuthError,
  apiForgot,
  apiLogin,
  apiLogout,
  fetchCurrentUser,
  miniAppTelegramLogin,
  telegramLogin,
  type TelegramAuthPayload,
} from './api-auth'

const auth = {
  verifyOtp: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
}
const functions = { invoke: vi.fn() }
const profileQuery = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
}

vi.mock('@/lib/supabase', () => ({
  supabase: { auth, functions, from: () => profileQuery },
}))

const payload: TelegramAuthPayload = {
  id: 424242,
  first_name: 'Hana',
  username: 'hana_m',
  auth_date: 1760000000,
  hash: 'a'.repeat(64),
}

const fakeUser = {
  id: 'u-1',
  email: 'tg424242@telegram.abqi.org.et',
  user_metadata: { name: 'Hana', role: 'teacher' },
}

beforeEach(() => {
  vi.clearAllMocks()
  profileQuery.select.mockReturnThis()
  profileQuery.eq.mockReturnThis()
  profileQuery.maybeSingle.mockResolvedValue({ data: null })
})

describe('api-auth (Telegram-only)', () => {
  it('exchanges the Telegram payload via the Edge Function + verifyOtp', async () => {
    functions.invoke.mockResolvedValue({
      data: { token_hash: 'one-time-hash', is_new_user: true },
      error: null,
    })
    auth.verifyOtp.mockResolvedValue({
      data: { user: fakeUser },
      error: null,
    })

    const result = await telegramLogin(payload, 'teacher')

    expect(functions.invoke).toHaveBeenCalledWith('telegram-auth', {
      body: { ...payload, roles: ['teacher'], role: 'teacher' },
    })
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'one-time-hash',
      type: 'magiclink',
    })
    expect(result.isNewUser).toBe(true)
    // Internal Telegram email is never exposed as a contact email.
    expect(result.user).toEqual({
      id: 'u-1',
      name: 'Hana',
      email: '',
      role: 'teacher',
      roles: ['teacher'],
    })
  })

  it('sends multiple chosen roles and reads additional_roles', async () => {
    functions.invoke.mockResolvedValue({
      data: {
        token_hash: 'one-time-hash',
        is_new_user: false,
        user: { roles: ['teacher', 'learner'] },
      },
      error: null,
    })
    auth.verifyOtp.mockResolvedValue({
      data: { user: fakeUser },
      error: null,
    })
    profileQuery.maybeSingle.mockResolvedValue({
      data: {
        name: 'Hana',
        role: 'teacher',
        additional_roles: ['learner'],
        username: null,
        must_change_password: false,
      },
    })

    const result = await telegramLogin({ init_data: 'signed-init-data' }, [
      'teacher',
      'learner',
    ])

    expect(functions.invoke).toHaveBeenCalledWith('telegram-auth', {
      body: {
        init_data: 'signed-init-data',
        roles: ['teacher', 'learner'],
        role: 'teacher',
      },
    })
    expect(result.user.role).toBe('teacher')
    expect(result.user.roles).toEqual(['teacher', 'learner'])
  })

  it('surfaces the Edge Function error honestly', async () => {
    functions.invoke.mockResolvedValue({
      data: null,
      error: {
        context: {
          status: 401,
          clone: () => ({
            json: () =>
              Promise.resolve({
                error: 'Telegram sign-in could not be verified.',
              }),
          }),
        },
      },
    })
    await expect(telegramLogin(payload)).rejects.toMatchObject({
      status: 401,
      message: 'Telegram sign-in could not be verified.',
    })
    expect(auth.verifyOtp).not.toHaveBeenCalled()
  })

  it('Mini App: 409 already-linked retries without link, signs in as Telegram account', async () => {
    functions.invoke
      .mockResolvedValueOnce({
        data: null,
        error: {
          context: {
            status: 409,
            clone: () => ({
              json: () =>
                Promise.resolve({
                  error:
                    'This Telegram account is already linked to a different Abqi account. Sign out and sign in with Telegram to use that account, or call 0995270894.',
                  code: 'telegram_already_linked',
                }),
            }),
          },
        },
      })
      .mockResolvedValueOnce({
        data: { token_hash: 'one-time-hash', is_new_user: false },
        error: null,
      })
    auth.verifyOtp.mockResolvedValue({
      data: { user: fakeUser },
      error: null,
    })

    const result = await miniAppTelegramLogin('signed-init-data')

    expect(functions.invoke).toHaveBeenNthCalledWith(1, 'telegram-auth', {
      body: { init_data: 'signed-init-data', link: true },
    })
    expect(functions.invoke).toHaveBeenNthCalledWith(2, 'telegram-auth', {
      body: { init_data: 'signed-init-data' },
    })
    expect(result.user.id).toBe('u-1')
  })

  it('Mini App: other errors keep exact message and are not retried', async () => {
    functions.invoke.mockResolvedValue({
      data: null,
      error: {
        context: {
          status: 422,
          clone: () => ({
            json: () =>
              Promise.resolve({
                error: 'Choose Teacher or Student to create your account.',
                code: 'role_required',
              }),
          }),
        },
      },
    })
    await expect(
      miniAppTelegramLogin('signed-init-data')
    ).rejects.toMatchObject({
      status: 422,
      code: 'role_required',
      message: 'Choose Teacher or Student to create your account.',
    })
    expect(functions.invoke).toHaveBeenCalledTimes(1)
  })

  it('treats no session as signed out', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'no session' },
    })
    await expect(fetchCurrentUser()).resolves.toBeNull()
  })

  it('logout errors surface as ApiAuthError', async () => {
    auth.signOut.mockResolvedValue({
      error: { message: 'network', status: 0 },
    })
    const err = await apiLogout().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiAuthError)
  })

  it('email paths are retired, not silently working', async () => {
    await expect(apiLogin('a@b.com', 'password123')).rejects.toMatchObject({
      status: 410,
    })
    await expect(apiForgot('a@b.com')).rejects.toMatchObject({ status: 410 })
  })
})
