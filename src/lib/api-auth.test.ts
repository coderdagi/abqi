import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiAuthError,
  apiLogin,
  apiLogout,
  apiSignup,
  fetchCurrentUser,
} from './api-auth'

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(body === null ? '' : JSON.stringify(body)),
  }
}

const fetchMock = vi.fn()

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('api-auth', () => {
  it('signs up against /api/auth/signup with cookies included', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await apiSignup({
      name: 'Hana Mekonnen',
      email: 'hana@abqi.com',
      password: '1234567',
      role: 'learner',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/signup',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({
          name: 'Hana Mekonnen',
          email: 'hana@abqi.com',
          password: '1234567',
          role: 'learner',
        }),
      })
    )
  })

  it('returns the user from a login response', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        user: { id: 7, name: 'Alex', email: 'a@b.com', role: 'teacher' },
      })
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiLogin('a@b.com', '1234567')).resolves.toEqual({
      id: 7,
      name: 'Alex',
      email: 'a@b.com',
      role: 'teacher',
    })
  })

  it('surfaces the server error message on a rejected login', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(401, { error: 'Invalid email or password.' })
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiLogin('a@b.com', 'wrong-pass')).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password.',
    })
  })

  it('treats a 401 from /me as signed out, not an error', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { error: 'Unauthorized' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchCurrentUser()).resolves.toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ method: 'GET', credentials: 'include' })
    )
  })

  it('reports an unreachable server honestly instead of faking success', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)

    const err = await apiLogout().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiAuthError)
    expect(err).toMatchObject({ status: 0 })
  })
})
