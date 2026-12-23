import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * Starter-template duplicate sign-in page. Neutralized: it now redirects
 * to the real sign-in. Delete this route + feature in a normal git PR
 * (snapshot pushes cannot delete files).
 */
export const Route = createFileRoute('/(auth)/sign-in-2')({
  beforeLoad: () => {
    throw redirect({ to: '/sign-in' })
  },
  component: () => null,
})
