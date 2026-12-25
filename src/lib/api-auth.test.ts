import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = {
  signUp: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  getUser: vi.fn(),
}
const profileQuery = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
}

vi.mock('@/lib/supabase', () => ({
  supabase: { auth, from: () => profileQuery },
}))

import { ApiAuthError, apiLogin, apiLogout, apiSignup, fetchCurrentUser } from './api-auth'

const fakeUser = {
  id: 'u-1',
  email: 'a@b.com',
  user_metadata: { name: 'Alex', role: 'teacher' },
  identities: [{ id: 'i-1' }],
}

beforeEach(() => {
  vi.clearAllMocks()
  profileQuery.select.mockReturnThis()
  profileQuery.eq.mockReturnThis()
  profileQuery.maybeSingle.mockResolvedValue({ data: null })
})

describe('api-auth (Supabase)', () => {
  it('signs up via Supabase with name/role metadata', async () => {
    auth.signUp.mockResolvedValue({ data: { user: fakeUser }, error: null })
    await apiSignup({ name: 'Hana', email: 'hana@abqi.com', password: '12345678', role: 'learner' })
    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'hana@abqi.com',
        options: expect.objectContaining({ data: { name: 'Hana', role: 'learner' } }),
      })
    )
  })

  it('rejects an already-registered email honestly', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { ...fakeUser, identities: [] } },
      error: null,
    })
    await expect(
      apiSignup({ name: 'Hana', email: 'hana@abqi.com', password: '12345678', role: 'learner' })
    ).rejects.toMatchObject({ status: 409 })
  })

  it('returns the user from a login', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user: fakeUser }, error: null })
    await expect(apiLogin('a@b.com', '12345678')).resolves.toEqual({
      id: 'u-1',
      name: 'Alex',
      email: 'a@b.com',
      role: 'teacher',
    })
  })

  it('surfaces the Supabase error on a rejected login', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid login credentials', status: 400 },
    })
    await expect(apiLogin('a@b.com', 'wrong')).rejects.toMatchObject({
      status: 400,
      message: 'Invalid login credentials',
    })
  })

  it('treats no session as signed out', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } })
    await expect(fetchCurrentUser()).resolves.toBeNull()
  })

  it('logout errors surface as ApiAuthError', async () => {
    auth.signOut.mockResolvedValue({ error: { message: 'network', status: 0 } })
    const err = await apiLogout().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiAuthError)
  })
})
