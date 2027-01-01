import { beforeEach, describe, expect, it, vi } from 'vitest'

const { auth, rpc } = vi.hoisted(() => ({
  auth: {
    signInWithOAuth: vi.fn(),
    linkIdentity: vi.fn(),
    getUserIdentities: vi.fn(),
  },
  rpc: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { auth, rpc },
}))
vi.mock('@/lib/funnel', () => ({
  recordSignInStarted: vi.fn(),
  recordSignInFinished: vi.fn(),
}))

import {
  completeRoleChoice,
  googleLogin,
  isGoogleEnabled,
  parseGoogleReturn,
} from './google-auth'

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/sign-in')
  auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null })
})

describe('google-auth', () => {
  it('is hidden until VITE_GOOGLE_ENABLED=true', () => {
    expect(isGoogleEnabled()).toBe(false)
  })

  it('starts OAuth to /sign-in and remembers pre-chosen roles', async () => {
    await googleLogin(['teacher', 'learner'])
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/sign-in`,
        queryParams: { prompt: 'select_account' },
      },
    })
    const ret = parseGoogleReturn()
    expect(ret.isReturn).toBe(true)
    expect(ret.roles).toEqual(['teacher', 'learner'])
    expect(ret.error).toBeNull()
  })

  it('turns a signup_disabled return into a friendly message', () => {
    window.history.replaceState(
      null,
      '',
      '/sign-in?error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed'
    )
    const ret = parseGoogleReturn()
    expect(ret.error).toMatch(/not switched on yet/)
    expect(window.location.search).toBe('')
  })

  it('turns a disabled-provider return into a friendly message', () => {
    window.history.replaceState(
      null,
      '',
      '/sign-in#error=access_denied&error_description=Unsupported+provider%3A+provider+is+disabled'
    )
    expect(parseGoogleReturn().error).toMatch(/not switched on yet/)
  })

  it('completeRoleChoice sends the multi-select roles to the RPC', async () => {
    rpc.mockResolvedValue({
      data: { role: 'teacher', roles: ['teacher', 'parent'] },
      error: null,
    })
    await expect(completeRoleChoice(['teacher', 'parent'])).resolves.toEqual(
      { role: 'teacher', roles: ['teacher', 'parent'] }
    )
    expect(rpc).toHaveBeenCalledWith('complete_role_choice', {
      p_roles: ['teacher', 'parent'],
    })
  })

  it('completeRoleChoice refuses an empty choice', async () => {
    await expect(completeRoleChoice([])).rejects.toThrow(/Choose Teacher/)
    expect(rpc).not.toHaveBeenCalled()
  })
})
