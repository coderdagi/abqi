import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { MessagesPage } from '@/features/messages'

/** `?thread=th-1` opens that conversation straight away. */
const messagesSearchSchema = z.object({
  thread: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/messages/')({
  validateSearch: messagesSearchSchema,
  component: MessagesPage,
})
