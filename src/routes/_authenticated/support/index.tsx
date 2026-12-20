import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { SupportPage } from '@/features/support'

/** `?post=sp-1` opens a thread, `?room=teachers` opens a room. */
const supportSearchSchema = z.object({
  post: z.string().optional().catch(undefined),
  room: z.enum(['students', 'teachers']).optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/support/')({
  validateSearch: supportSearchSchema,
  component: SupportPage,
})
