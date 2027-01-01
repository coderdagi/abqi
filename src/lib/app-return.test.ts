import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  APP_RETURN_URL,
  appReturnFromSearch,
  buildAppReturnRedirect,
  currentAppReturn,
  redirectToAppReturnIfRequested,
} from './app-return'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: vi.fn() } },
}))

beforeEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/sign-in')
})

describe('app-return (Expo deep link)', () => {
  it('honours only the exact abqi://auth-callback value', () => {
    expect(appReturnFromSearch('?app_return=abqi%3A%2F%2Fauth-callback')).toBe(
      APP_RETURN_URL
    )
    for (const bad of [
      '?app_return=exp://auth-callback',
      '?app_return=https://evil.example/auth-callback',
      '?app_return=abqi://auth-callback/extra',
      '?app_return=abqi://auth-callback?next=https://evil.example',
      '?app_return=abqi://evil',
      '?app_return=',
      '',
    ]) {
      expect(appReturnFromSearch(bad)).toBeNull()
    }
  })

  it('remembers a valid app_return through role choice / redirects', () => {
    window.history.replaceState(
      null,
      '',
      '/sign-in?app_return=abqi%3A%2F%2Fauth-callback'
    )
    expect(currentAppReturn()).toBe(APP_RETURN_URL)
    // Google return / role-choice navigation drops the query string.
    window.history.replaceState(null, '', '/sign-in')
    expect(currentAppReturn()).toBe(APP_RETURN_URL)
  })

  it('builds the fragment the app AuthProvider parses', () => {
    expect(
      buildAppReturnRedirect({
        access_token: 'a+b/c=',
        refresh_token: 'r&x',
      })
    ).toBe('abqi://auth-callback#access_token=a%2Bb%2Fc%3D&refresh_token=r%26x')
  })

  it('redirects with the session when app_return was requested', async () => {
    const assign = vi.fn()
    await expect(
      redirectToAppReturnIfRequested({
        search: '?app_return=abqi%3A%2F%2Fauth-callback',
        getSession: () =>
          Promise.resolve({
            data: {
              session: { access_token: 'at', refresh_token: 'rt' },
            },
            error: null,
          }),
        assign,
      })
    ).resolves.toBe(true)
    expect(assign).toHaveBeenCalledWith(
      'abqi://auth-callback#access_token=at&refresh_token=rt'
    )
  })

  it('is a no-op for a normal web sign-in', async () => {
    const assign = vi.fn()
    await expect(
      redirectToAppReturnIfRequested({ search: '', assign })
    ).resolves.toBe(false)
    expect(assign).not.toHaveBeenCalled()
  })

  it('errors clearly instead of silently staying when no session', async () => {
    await expect(
      redirectToAppReturnIfRequested({
        search: '?app_return=abqi%3A%2F%2Fauth-callback',
        getSession: () =>
          Promise.resolve({ data: { session: null }, error: null }),
        assign: vi.fn(),
      })
    ).rejects.toThrow(/no session was found to return to the Abqi app/)
  })
})
