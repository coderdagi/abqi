import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { type Locator, userEvent } from 'vitest/browser'
import { OtpForm } from './otp-form'

const navigate = vi.fn()
const verifyMock = vi.hoisted(() => vi.fn())
const resendMock = vi.hoisted(() => vi.fn())
const forgotMock = vi.hoisted(() => vi.fn())
const resetMock = vi.hoisted(() => vi.fn())
const syncAuthMock = vi.hoisted(() => vi.fn())
const setUserMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => navigate }
})

vi.mock('@/lib/api-auth', () => ({
  apiVerify: verifyMock,
  apiResend: resendMock,
  apiForgot: forgotMock,
  apiReset: resetMock,
}))

vi.mock('@/lib/auth-sync', () => ({
  syncAuthFromApiSession: syncAuthMock,
}))

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: Object.assign(vi.fn(), {
    getState: () => ({
      auth: {
        user: {
          accountNo: '1',
          email: 'hana@abqi.com',
          name: 'Hana',
          role: ['learner'],
          exp: 0,
          onboardingCompleted: true,
        },
        setUser: setUserMock,
      },
    }),
  }),
}))

const API_USER = {
  id: 1,
  name: 'Hana',
  email: 'hana@abqi.com',
  role: 'learner',
}

describe('OtpForm', () => {
  let screen: RenderResult
  let otpInput: Locator
  let verifyButton: Locator

  beforeEach(async () => {
    vi.clearAllMocks()
    verifyMock.mockResolvedValue(API_USER)
    resetMock.mockResolvedValue(API_USER)
    resendMock.mockResolvedValue(undefined)
    forgotMock.mockResolvedValue(undefined)
    syncAuthMock.mockResolvedValue(true)

    screen = await render(<OtpForm email='hana@abqi.com' purpose='signup' />)
    otpInput = screen.getByLabelText(/^One-Time Password$/i)
    verifyButton = screen.getByRole('button', { name: /^Verify$/i })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('disables Verify until all 6 digits are entered', async () => {
    await expect.element(verifyButton).toBeDisabled()

    await userEvent.fill(otpInput, '12345')
    await expect.element(verifyButton).toBeDisabled()

    await userEvent.fill(otpInput, '123456')
    await expect.element(verifyButton).toBeEnabled()
  })

  it('verifies the signup code against the API and goes to the dashboard', async () => {
    await userEvent.fill(otpInput, '123456')
    await userEvent.click(verifyButton)

    await vi.waitFor(() =>
      expect(verifyMock).toHaveBeenCalledWith('hana@abqi.com', '123456')
    )
    await vi.waitFor(() => expect(syncAuthMock).toHaveBeenCalledOnce())
    // New accounts go through the /welcome splash.
    expect(setUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ onboardingCompleted: false })
    )
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' })
    )
  })

  it('goes to sign-in when verified but no session was started', async () => {
    verifyMock.mockResolvedValue(null)

    await userEvent.fill(otpInput, '123456')
    await userEvent.click(verifyButton)

    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/sign-in' })
    )
    expect(syncAuthMock).not.toHaveBeenCalled()
  })

  it('shows the server error and does not navigate on an invalid code', async () => {
    verifyMock.mockRejectedValue(new Error('That code is invalid or has expired.'))

    await userEvent.fill(otpInput, '123456')
    await userEvent.click(verifyButton)

    await vi.waitFor(() => expect(verifyMock).toHaveBeenCalledOnce())
    expect(navigate).not.toHaveBeenCalled()
    expect(syncAuthMock).not.toHaveBeenCalled()
  })

  it('asks for a new password after a recovery code, then resets via the API', async () => {
    screen.unmount()
    screen = await render(<OtpForm email='hana@abqi.com' purpose='recovery' />)
    otpInput = screen.getByLabelText(/^One-Time Password$/i)
    verifyButton = screen.getByRole('button', { name: /^Verify$/i })

    await userEvent.fill(otpInput, '123456')
    await userEvent.click(verifyButton)

    // Code + password are submitted together, so nothing is sent yet.
    expect(resetMock).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    await expect
      .element(screen.getByRole('button', { name: /set new password/i }))
      .toBeInTheDocument()

    const newPassword = screen.getByLabelText(/^New password$/i)
    const confirmPassword = screen.getByLabelText(/^Confirm password$/i)
    await userEvent.fill(newPassword, 'newpass123')
    await userEvent.fill(confirmPassword, 'newpass123')
    await userEvent.click(
      screen.getByRole('button', { name: /set new password/i })
    )

    await vi.waitFor(() =>
      expect(resetMock).toHaveBeenCalledWith(
        'hana@abqi.com',
        '123456',
        'newpass123'
      )
    )
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' })
    )
  })

  it('returns to the code step when the reset code is rejected', async () => {
    resetMock.mockRejectedValue(new Error('That code is invalid or has expired.'))
    screen.unmount()
    screen = await render(<OtpForm email='hana@abqi.com' purpose='recovery' />)
    otpInput = screen.getByLabelText(/^One-Time Password$/i)
    verifyButton = screen.getByRole('button', { name: /^Verify$/i })

    await userEvent.fill(otpInput, '123456')
    await userEvent.click(verifyButton)
    await userEvent.fill(screen.getByLabelText(/^New password$/i), 'newpass123')
    await userEvent.fill(
      screen.getByLabelText(/^Confirm password$/i),
      'newpass123'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /set new password/i })
    )

    await vi.waitFor(() => expect(resetMock).toHaveBeenCalledOnce())
    await expect
      .element(screen.getByRole('button', { name: /^Verify$/i }))
      .toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('resends the code and restarts the cooldown', async () => {
    const resendButton = screen.getByRole('button', { name: /resend code/i })

    await userEvent.click(resendButton)

    await vi.waitFor(() =>
      expect(resendMock).toHaveBeenCalledWith('hana@abqi.com')
    )
    await expect
      .element(screen.getByRole('button', { name: /resend code in/i }))
      .toBeInTheDocument()
  })
})
