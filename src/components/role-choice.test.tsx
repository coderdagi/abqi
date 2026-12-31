import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import type { SignupRole } from '@/lib/api-auth'
import { RoleChoice } from './role-choice'

function Harness() {
  const [roles, setRoles] = useState<SignupRole[]>([])
  return (
    <>
      <RoleChoice value={roles} onChange={setRoles} />
      <p data-testid='chosen'>{roles.join(',') || 'none'}</p>
    </>
  )
}

describe('RoleChoice (multi-select)', () => {
  it('starts with nothing selected', async () => {
    const screen = await render(<Harness />)
    await expect
      .element(screen.getByRole('checkbox', { name: /Teacher/i }))
      .toHaveAttribute('aria-checked', 'false')
    await expect
      .element(screen.getByRole('checkbox', { name: /Student/i }))
      .toHaveAttribute('aria-checked', 'false')
    await expect.element(screen.getByTestId('chosen')).toHaveTextContent('none')
  })

  it('allows Teacher + Student together, and toggling off', async () => {
    const screen = await render(<Harness />)
    await userEvent.click(screen.getByRole('checkbox', { name: /Teacher/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Student/i }))
    await expect
      .element(screen.getByTestId('chosen'))
      .toHaveTextContent('teacher,learner')
    await expect
      .element(screen.getByRole('checkbox', { name: /Teacher/i }))
      .toHaveAttribute('aria-checked', 'true')

    await userEvent.click(screen.getByRole('checkbox', { name: /Teacher/i }))
    await expect
      .element(screen.getByTestId('chosen'))
      .toHaveTextContent('learner')
  })

  it('Parent is a third toggle', async () => {
    const screen = await render(<Harness />)
    await userEvent.click(screen.getByRole('checkbox', { name: /Parent/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Teacher/i }))
    await expect
      .element(screen.getByTestId('chosen'))
      .toHaveTextContent('parent,teacher')
  })
})
