import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { type Locator, userEvent } from 'vitest/browser'
import { SignUpForm } from './sign-up-form'

const FORM_MESSAGES = {
  nameEmpty: 'Please enter your full name.',
  emailEmpty: 'Please enter your email.',
  passwordEmpty: 'Please enter your password.',
  confirmPasswordEmpty: 'Please confirm your password.',
  passwordMismatch: "Passwords don't match.",
} as const

const navigate = vi.fn()

const signupMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api-auth', () => ({
  apiSignup: signupMock,
}))

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => navigate }
})

describe('SignUpForm', () => {
  let screen: RenderResult
  let nameInput: Locator
  let emailInput: Locator
  let passwordInput: Locator
  let confirmPasswordInput: Locator
  let submitButton: Locator

  beforeEach(async () => {
    vi.clearAllMocks()
    signupMock.mockResolvedValue(undefined)

    screen = await render(<SignUpForm />)
    nameInput = screen.getByLabelText(/^Full name$/i)
    emailInput = screen.getByRole('textbox', { name: /^Email$/i })
    passwordInput = screen.getByLabelText(/^Password$/i)
    confirmPasswordInput = screen.getByLabelText(/^Confirm Password$/i)
    submitButton = screen.getByRole('button', { name: /^Create Account$/i })
  })

  it('renders fields and submit button', async () => {
    await expect.element(nameInput).toBeInTheDocument()
    await expect.element(emailInput).toBeInTheDocument()
    await expect.element(passwordInput).toBeInTheDocument()
    await expect.element(confirmPasswordInput).toBeInTheDocument()
    await expect.element(submitButton).toBeInTheDocument()
  })

  it('shows validation messages when submitting empty form', async () => {
    await userEvent.click(submitButton)

    await expect
      .element(screen.getByText(FORM_MESSAGES.nameEmpty))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(FORM_MESSAGES.emailEmpty))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(FORM_MESSAGES.passwordEmpty))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(FORM_MESSAGES.confirmPasswordEmpty))
      .toBeInTheDocument()

    expect(signupMock).not.toHaveBeenCalled()
  })

  it('shows a mismatch error when passwords do not match', async () => {
    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'a@b.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '7654321')

    await userEvent.click(submitButton)
    await expect
      .element(screen.getByText(FORM_MESSAGES.passwordMismatch))
      .toBeInTheDocument()

    expect(signupMock).not.toHaveBeenCalled()
  })

  it('disables submit while submitting and re-enables once the API responds', async () => {
    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'new@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')

    await userEvent.click(submitButton)
    await expect.element(submitButton).toBeDisabled()

    await expect.element(submitButton).toBeEnabled()
    expect(signupMock).toHaveBeenCalledOnce()
  })

  it('creates the account via the API and sends the visitor to enter their email code', async () => {
    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'new@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')

    await userEvent.click(submitButton)

    expect(signupMock).toHaveBeenCalledWith({
      name: 'Hana Mekonnen',
      email: 'new@abqi.com',
      password: '1234567',
      role: 'learner',
    })
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/otp',
        search: { email: 'new@abqi.com', purpose: 'signup' },
        replace: true,
      })
    )
  })

  it('does not navigate when the API rejects the sign-up', async () => {
    signupMock.mockRejectedValue(new Error('Email already registered.'))

    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'new@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')

    await userEvent.click(submitButton)

    await expect.element(submitButton).toBeEnabled()
    expect(navigate).not.toHaveBeenCalled()
  })
})
