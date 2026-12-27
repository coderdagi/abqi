import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { UserAuthForm } from './user-auth-form'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return { ...actual, useNavigate: () => vi.fn() }
})

describe('UserAuthForm (Telegram + admin username)', () => {
  it('shows Telegram and username/password, no email/code fields', async () => {
    const screen = await render(<UserAuthForm />)
    await expect
      .element(screen.getByRole('button', { name: /Sign in with Telegram/i }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByPlaceholder(/Username/i))
      .toBeInTheDocument()
    await expect
      .element(screen.getByPlaceholder(/^Password$/i))
      .toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /^Email$/i }).query()).toBeNull()
  })
})
