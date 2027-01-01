import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { SignUp } from '@/features/auth/sign-up'

const searchSchema = z.object({
  // Expo app handoff; only exact abqi://auth-callback is honoured
  // (src/lib/app-return.ts). Declared so the router keeps it in URL.
  app_return: z.string().optional(),
})

export const Route = createFileRoute('/(auth)/sign-up')({
  component: SignUp,
  validateSearch: searchSchema,
})
