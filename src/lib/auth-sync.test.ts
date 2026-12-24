import { clearCookies } from '@/test-utils/cookies'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import { syncAuthFromApiSession } from './auth-sync'

const fetchCurrentUserMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-auth')>()
  return { ...actual, fetchCurrentUser: fetchCurrentUserMock }
})

describe('syncAuthFromApiSession', () => {
  beforeEach(() => {
    clearCookies()
    useAuthStore.getState().auth.reset()
    vi.clearAllMocks()
  })

  it('returns false and does nothing when there is no session and no stale user', async () => {
    fetchCurrentUserMock.mockResolvedValue(null)

    const authenticated = await syncAuthFromApiSession()

    expect(authenticated).toBe(false)
    expect(useAuthStore.getState().auth.user).toBeNull()
  })

  it('clears a stale signed-in store when the API reports no session', async () => {
    useAuthStore.getState().auth.setUser({
      accountNo: 'ACC-1',
      email: 'old@example.com',
      role: ['learner'],
      exp: 0,
    })
    useAuthStore.getState().auth.setAccessToken('legacy-token')
    fetchCurrentUserMock.mockResolvedValue(null)

    const authenticated = await syncAuthFromApiSession()

    expect(authenticated).toBe(false)
    expect(useAuthStore.getState().auth.user).toBeNull()
    expect(useAuthStore.getState().auth.accessToken).toBe('')
  })

  it('hydrates the store from the API session and clears any legacy token', async () => {
    useAuthStore.getState().auth.setAccessToken('legacy-token')
    fetchCurrentUserMock.mockResolvedValue({
      id: 42,
      name: 'Alex',
      email: 'a@b.com',
      role: 'teacher',
    })

    const authenticated = await syncAuthFromApiSession()

    expect(authenticated).toBe(true)
    expect(useAuthStore.getState().auth.user).toEqual(
      expect.objectContaining({
        email: 'a@b.com',
        name: 'Alex',
        role: ['teacher'],
        accountNo: '42',
        onboardingCompleted: true,
      })
    )
    expect(useAuthStore.getState().auth.accessToken).toBe('')
  })

  it('keeps a pending onboarding flag for the same account', async () => {
    useAuthStore.getState().auth.setUser({
      accountNo: '42',
      email: 'a@b.com',
      name: 'Alex',
      role: ['learner'],
      exp: 0,
      onboardingCompleted: false,
    })
    fetchCurrentUserMock.mockResolvedValue({
      id: 42,
      name: 'Alex',
      email: 'a@b.com',
      role: 'learner',
    })

    const authenticated = await syncAuthFromApiSession()

    expect(authenticated).toBe(true)
    expect(useAuthStore.getState().auth.user?.onboardingCompleted).toBe(false)
  })

  it('leaves the snapshot untouched when the server is unreachable', async () => {
    useAuthStore.getState().auth.setUser({
      accountNo: '42',
      email: 'a@b.com',
      name: 'Alex',
      role: ['learner'],
      exp: 0,
    })
    fetchCurrentUserMock.mockRejectedValue(new Error('network down'))

    const authenticated = await syncAuthFromApiSession()

    expect(authenticated).toBe(true)
    expect(useAuthStore.getState().auth.user?.email).toBe('a@b.com')
  })
})
