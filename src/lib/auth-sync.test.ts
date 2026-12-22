import { clearCookies } from '@/test-utils/cookies'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import { syncAuthFromSupabaseSession } from './auth-sync'

const getSessionMock = vi.hoisted(() => vi.fn())
const fetchOwnProfileMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: getSessionMock } },
  fetchOwnProfile: fetchOwnProfileMock,
}))

describe('syncAuthFromSupabaseSession', () => {
  beforeEach(() => {
    clearCookies()
    useAuthStore.getState().auth.reset()
    vi.clearAllMocks()
  })

  it('returns false and does nothing when there is no session and no stale user', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } })

    const authenticated = await syncAuthFromSupabaseSession()

    expect(authenticated).toBe(false)
    expect(fetchOwnProfileMock).not.toHaveBeenCalled()
    expect(useAuthStore.getState().auth.user).toBeNull()
  })

  it('clears a stale signed-in store when Supabase reports no session', async () => {
    useAuthStore.getState().auth.setUser({
      accountNo: 'ACC-1',
      email: 'old@example.com',
      role: ['learner'],
      exp: 0,
    })
    useAuthStore.getState().auth.setAccessToken('stale-token')
    getSessionMock.mockResolvedValue({ data: { session: null } })

    const authenticated = await syncAuthFromSupabaseSession()

    expect(authenticated).toBe(false)
    expect(useAuthStore.getState().auth.user).toBeNull()
    expect(useAuthStore.getState().auth.accessToken).toBe('')
  })

  it('hydrates the store from a fresh Supabase session', async () => {
    getSessionMock.mockResolvedValue({
      data: {
        session: {
          user: { id: '12345678-aaaa-bbbb', email: 'a@b.com' },
          access_token: 'tok-1',
          expires_at: 1_900_000_000,
        },
      },
    })
    fetchOwnProfileMock.mockResolvedValue({ name: 'Alex', role: 'teacher' })

    const authenticated = await syncAuthFromSupabaseSession()

    expect(authenticated).toBe(true)
    expect(useAuthStore.getState().auth.user).toEqual(
      expect.objectContaining({
        email: 'a@b.com',
        name: 'Alex',
        role: ['teacher'],
        accountNo: '12345678',
      })
    )
    expect(useAuthStore.getState().auth.accessToken).toBe('tok-1')
  })

  it('falls back to a learner role and the email handle when there is no profile row yet', async () => {
    getSessionMock.mockResolvedValue({
      data: {
        session: {
          user: { id: '12345678-aaaa-bbbb', email: 'brandnew@abqi.com' },
          access_token: 'tok-1',
          expires_at: 1_900_000_000,
        },
      },
    })
    fetchOwnProfileMock.mockResolvedValue(null)

    await syncAuthFromSupabaseSession()

    expect(useAuthStore.getState().auth.user).toEqual(
      expect.objectContaining({ name: 'brandnew', role: ['learner'] })
    )
  })

  it('refreshes only the token when the store already matches the session', async () => {
    useAuthStore.getState().auth.setUser({
      accountNo: 'EXISTING',
      email: 'a@b.com',
      name: 'Existing Name',
      role: ['learner'],
      exp: 0,
    })
    getSessionMock.mockResolvedValue({
      data: {
        session: {
          user: { id: '12345678-aaaa-bbbb', email: 'a@b.com' },
          access_token: 'tok-2',
          expires_at: 1_900_000_000,
        },
      },
    })

    const authenticated = await syncAuthFromSupabaseSession()

    expect(authenticated).toBe(true)
    expect(fetchOwnProfileMock).not.toHaveBeenCalled()
    expect(useAuthStore.getState().auth.user?.name).toBe('Existing Name')
    expect(useAuthStore.getState().auth.accessToken).toBe('tok-2')
  })
})
