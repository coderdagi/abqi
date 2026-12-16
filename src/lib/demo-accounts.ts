export type DemoRole = 'learner' | 'teacher' | 'parent' | 'admin' | 'owner'

export interface DemoAccount {
  email: string
  password: string
  role: DemoRole
  label: string
  name: string
}

/**
 * Mock accounts used by the sign-in form. Authentication is a local mock —
 * these credentials only set the role on the mocked user in the auth store.
 */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'learner@abki.com',
    password: 'learner123',
    role: 'learner',
    label: 'Learner',
    name: 'Hana M.',
  },
  {
    email: 'teacher@abki.com',
    password: 'teacher123',
    role: 'teacher',
    label: 'Teacher',
    name: 'Dawit B.',
  },
  {
    email: 'parent@abki.com',
    password: 'parent123',
    role: 'parent',
    label: 'Parent',
    name: 'Selam T.',
  },
  {
    email: 'admin@abki.com',
    password: 'admin123',
    role: 'admin',
    label: 'Admin',
    name: 'Abki Admin',
  },
  {
    email: 'owner@abki.com',
    password: 'owner123',
    role: 'owner',
    label: 'Owner',
    name: 'Abki Founder',
  },
]

export function getDemoAccount(email: string): DemoAccount | undefined {
  const normalized = email.trim().toLowerCase()
  return DEMO_ACCOUNTS.find((account) => account.email === normalized)
}
