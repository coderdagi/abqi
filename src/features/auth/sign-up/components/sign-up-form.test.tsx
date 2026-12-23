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
const setUserMock = vi.fn()
const setAccessTokenMock = vi.fn()

const signUpMock = vi.hoisted(() => vi.fn())
const fetchOwnProfileMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: signUpMock,
    },
  },
  fetchOwnProfile: fetchOwnProfileMock,
}))

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => navigate }
})

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({
    auth: {
      setUser: setUserMock,
      setAccessToken: setAccessTokenMock,
    },
  }),
}))

describe('SignUpForm', () => {
  let screen: RenderResult
  let nameInput: Locator
  let emailInput: Locator
  let passwordInput: Locator
  let confirmPasswordInput: Locator
  let submitButton: Locator


  async function acceptConsent() {
    await userEvent.click(screen.getByLabelText(/I am 18 or older/i))
    await userEvent.click(
      screen.getByRole('checkbox', { name: /I accept the/i })
    )
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    signUpMock.mockResolvedValue({
      data: {
        user: {
          id: '12345678-aaaa-bbbb-cccc-ddddddddddd',
          email: 'new@abqi.com',
        },
        session: { access_token: 'real-access-token' },
      },
      error: null,
    })
    fetchOwnProfileMock.mockResolvedValue({
      name: 'Hana Mekonnen',
      role: 'learner',
    })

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

    expect(signUpMock).not.toHaveBeenCalled()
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

    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('disables submit while submitting and re-enables once Supabase responds', async () => {
    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'new@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')
    await acceptConsent()

    await userEvent.click(submitButton)
    await expect.element(submitButton).toBeDisabled()

    await expect.element(submitButton).toBeEnabled()
    expect(signUpMock).toHaveBeenCalledOnce()
  })

  it('signs the new account in and opens the dashboard', async () => {
    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'new@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')
    await acceptConsent()

    await userEvent.click(submitButton)

    expect(signUpMock).toHaveBeenCalledWith({
      email: 'new@abqi.com',
      password: '1234567',
      options: {
        data: expect.objectContaining({
          name: 'Hana Mekonnen',
          role: 'learner',
          age_declared_18_plus: true,
          terms_version: expect.any(String),
        }),
      },
    })

    await vi.waitFor(() => expect(setUserMock).toHaveBeenCalledOnce())
    expect(setUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new@abqi.com',
        name: 'Hana Mekonnen',
        role: ['learner'],
        exp: expect.any(Number),
      })
    )
    expect(setAccessTokenMock).toHaveBeenCalledWith('real-access-token')
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/dashboard',
        replace: true,
      })
    )
  })

  it('sends the visitor to enter their email code when confirmation is required', async () => {
    signUpMock.mockResolvedValue({
      data: {
        user: {
          id: '12345678-aaaa-bbbb-cccc-ddddddddddd',
          email: 'new@abqi.com',
        },
        session: null,
      },
      error: null,
    })

    await userEvent.fill(nameInput, 'Hana Mekonnen')
    await userEvent.fill(emailInput, 'new@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')
    await acceptConsent()

    await userEvent.click(submitButton)

    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/otp',
        search: { email: 'new@abqi.com', purpose: 'signup' },
        replace: true,
      })
    )
    expect(setUserMock).not.toHaveBeenCalled()
  })

  it('blocks under-18 self-serve sign-up and routes to a parent/guardian', async () => {
    await userEvent.fill(nameInput, 'Young Learner')
    await userEvent.fill(emailInput, 'young@abqi.com')
    await userEvent.fill(passwordInput, '1234567')
    await userEvent.fill(confirmPasswordInput, '1234567')
    await userEvent.click(screen.getByLabelText(/I am under 18/i))
    await userEvent.click(
      screen.getByRole('checkbox', { name: /I accept the/i })
    )

    await userEvent.click(submitButton)

    await expect
      .element(screen.getByText(/accounts are for adults/i))
      .toBeInTheDocument()
    expect(signUpMock).not.toHaveBeenCalled()
  })
})
