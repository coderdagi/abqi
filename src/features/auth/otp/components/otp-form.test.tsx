import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { OtpForm } from './otp-form'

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

describe('OtpForm (retired)', () => {
  it('explains Telegram-only sign-in instead of asking for a code', async () => {
    const screen = await render(<OtpForm />)
    await expect
      .element(screen.getByText(/no longer sends email codes/i))
      .toBeInTheDocument()
    expect(screen.getByRole('textbox').query()).toBeNull()
  })
})
