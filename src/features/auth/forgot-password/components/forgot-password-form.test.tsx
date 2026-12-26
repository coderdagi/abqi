import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { ForgotPasswordForm } from './forgot-password-form'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    Link: ({ children, to, ...rest }: { children?: React.ReactNode; to: string }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  }
})

describe('ForgotPasswordForm (retired)', () => {
  it('explains Telegram-only sign-in instead of asking for email', async () => {
    const screen = await render(<ForgotPasswordForm />)
    await expect
      .element(screen.getByText(/no longer uses passwords/i))
      .toBeInTheDocument()
    expect(screen.getByRole('textbox').query()).toBeNull()
  })
})
