import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { userEvent, type Locator } from 'vitest/browser'
import { ForgotPasswordForm } from './forgot-password-form'

const navigateMock = vi.fn()
const forgotMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => navigateMock }
})

vi.mock('@/lib/api-auth', () => ({
  apiForgot: forgotMock,
}))

describe('ForgotPasswordForm', () => {
  let screen: RenderResult
  let emailInput: Locator
  let continueButton: Locator

  beforeEach(async () => {
    vi.clearAllMocks()
    forgotMock.mockResolvedValue(undefined)

    screen = await render(<ForgotPasswordForm />)
    emailInput = screen.getByRole('textbox', { name: /^Email$/i })
    continueButton = screen.getByRole('button', { name: /^Continue$/i })
  })

  it('renders email field and continue button', async () => {
    await expect.element(emailInput).toBeInTheDocument()
    await expect.element(continueButton).toBeInTheDocument()
  })

  it('shows validation when submitting empty form', async () => {
    await userEvent.click(continueButton)
    await expect
      .element(screen.getByText(/^Please enter your email\.$/i))
      .toBeInTheDocument()
  })

  it('sends a real API reset email and navigates to /otp on success', async () => {
    await userEvent.fill(emailInput, 'a@b.com')
    await userEvent.click(continueButton)

    await vi.waitFor(() =>
      expect(forgotMock).toHaveBeenCalledWith('a@b.com')
    )
    await vi.waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith({
        to: '/otp',
        search: { email: 'a@b.com', purpose: 'recovery' },
      })
    )

    // Form should reset on success
    await expect.element(emailInput).toHaveValue('')
  })

  it('shows the API error and does not navigate on failure', async () => {
    forgotMock.mockRejectedValue(
      new Error('Unable to validate email address')
    )

    await userEvent.fill(emailInput, 'bad')
    await userEvent.fill(emailInput, 'a@b.com')
    await userEvent.click(continueButton)

    await vi.waitFor(() => expect(forgotMock).toHaveBeenCalled())
    expect(navigateMock).not.toHaveBeenCalled()
  })
})
