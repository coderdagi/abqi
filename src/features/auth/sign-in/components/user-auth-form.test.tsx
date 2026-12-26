import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { UserAuthForm } from './user-auth-form'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => vi.fn() }
})

describe('UserAuthForm (Telegram-only)', () => {
  it('shows Telegram sign-in, no email/password fields', async () => {
    const screen = await render(<UserAuthForm />)
    // VITE_TELEGRAM_BOT_USERNAME is unset in tests: honest disabled state.
    await expect
      .element(screen.getByText(/Telegram login is not configured yet/i))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: /Sign in with Telegram/i }))
      .toBeDisabled()
    expect(screen.getByLabelText(/^Password$/i).query()).toBeNull()
    expect(screen.getByRole('textbox', { name: /^Email$/i }).query()).toBeNull()
  })
})
