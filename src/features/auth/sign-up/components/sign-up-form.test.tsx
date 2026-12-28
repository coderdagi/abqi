import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { SignUpForm } from './sign-up-form'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => vi.fn() }
})

describe('SignUpForm (Telegram-only)', () => {
  it('keeps role choice, drops email/password fields', async () => {
    const screen = await render(<SignUpForm />)
    await expect
      .element(screen.getByText(/Teacher or a Student/i))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('radio', { name: /Teacher/i }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('radio', { name: /Student/i }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(/Telegram login is not configured yet/i))
      .toBeInTheDocument()
    expect(screen.getByLabelText(/^Password$/i).query()).toBeNull()
    expect(screen.getByRole('textbox', { name: /^Email$/i }).query()).toBeNull()
  })
})
