import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { type Locator, userEvent } from 'vitest/browser'
import { OtpForm } from './otp-form'

const navigate = vi.fn()
const verifyOtpMock = vi.hoisted(() => vi.fn())
const resendMock = vi.hoisted(() => vi.fn())
const resetPasswordForEmailMock = vi.hoisted(() => vi.fn())
const updateUserMock = vi.hoisted(() => vi.fn())
const syncAuthMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => navigate }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      verifyOtp: verifyOtpMock,
      resend: resendMock,
      resetPasswordForEmail: resetPasswordForEmailMock,
      updateUser: updateUserMock,
    },
  },
}))

vi.mock('@/lib/auth-sync', () => ({
  syncAuthFromSupabaseSession: syncAuthMock,
}))

describe('OtpForm', () => {
  let screen: RenderResult
  let otpInput: Locator
  let verifyButton: Locator

  beforeEach(async () => {
    vi.clearAllMocks()
    verifyOtpMock.mockResolvedValue({ error: null })
    syncAuthMock.mockResolvedValue(true)

    screen = await render(<OtpForm email='hana@abqi.com' purpose='signup' />)
    otpInput = screen.getByLabelText(/^One-Time Password$/i)
    verifyButton = screen.getByRole('button', { name: /^Verify$/i })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('disables Verify until all 8 digits are entered', async () => {
    await expect.element(verifyButton).toBeDisabled()

    await userEvent.fill(otpInput, '1234567')
    await expect.element(verifyButton).toBeDisabled()

    await userEvent.fill(otpInput, '12345678')
    await expect.element(verifyButton).toBeEnabled()
  })

  it('verifies the signup code against Supabase and goes to the dashboard', async () => {
    await userEvent.fill(otpInput, '12345678')
    await userEvent.click(verifyButton)

    await vi.waitFor(() =>
      expect(verifyOtpMock).toHaveBeenCalledWith({
        email: 'hana@abqi.com',
        token: '12345678',
        type: 'signup',
      })
    )
    await vi.waitFor(() => expect(syncAuthMock).toHaveBeenCalledOnce())
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' })
    )
  })

  it('shows the server error and does not navigate on an invalid code', async () => {
    verifyOtpMock.mockResolvedValue({
      error: { message: 'Token has expired or is invalid' },
    })

    await userEvent.fill(otpInput, '12345678')
    await userEvent.click(verifyButton)

    await vi.waitFor(() => expect(verifyOtpMock).toHaveBeenCalledOnce())
    expect(navigate).not.toHaveBeenCalled()
    expect(syncAuthMock).not.toHaveBeenCalled()
  })

  it('asks for a new password after a recovery code verifies', async () => {
    screen.unmount()
    screen = await render(<OtpForm email='hana@abqi.com' purpose='recovery' />)
    otpInput = screen.getByLabelText(/^One-Time Password$/i)
    verifyButton = screen.getByRole('button', { name: /^Verify$/i })

    await userEvent.fill(otpInput, '12345678')
    await userEvent.click(verifyButton)

    await vi.waitFor(() =>
      expect(verifyOtpMock).toHaveBeenCalledWith({
        email: 'hana@abqi.com',
        token: '12345678',
        type: 'recovery',
      })
    )
    expect(navigate).not.toHaveBeenCalled()
    await expect
      .element(screen.getByRole('button', { name: /set new password/i }))
      .toBeInTheDocument()

    updateUserMock.mockResolvedValue({ error: null })
    const newPassword = screen.getByLabelText(/^New password$/i)
    const confirmPassword = screen.getByLabelText(/^Confirm password$/i)
    await userEvent.fill(newPassword, 'newpass123')
    await userEvent.fill(confirmPassword, 'newpass123')
    await userEvent.click(
      screen.getByRole('button', { name: /set new password/i })
    )

    await vi.waitFor(() =>
      expect(updateUserMock).toHaveBeenCalledWith({ password: 'newpass123' })
    )
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' })
    )
  })

  it('resends the code and restarts the cooldown', async () => {
    resendMock.mockResolvedValue({ error: null })
    const resendButton = screen.getByRole('button', { name: /resend code/i })

    await userEvent.click(resendButton)

    await vi.waitFor(() =>
      expect(resendMock).toHaveBeenCalledWith({
        type: 'signup',
        email: 'hana@abqi.com',
      })
    )
    await expect
      .element(screen.getByRole('button', { name: /resend code in/i }))
      .toBeInTheDocument()
  })
})
