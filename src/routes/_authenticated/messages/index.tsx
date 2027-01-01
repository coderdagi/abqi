import { useEffect } from 'react'
import z from 'zod'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { MessagesPage } from '@/features/messages'

/** Legacy `?thread=<conversationId>` links open that thread directly. */
const messagesSearchSchema = z.object({
  thread: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/messages/')({
  validateSearch: messagesSearchSchema,
  component: MessagesRoute,
})

function MessagesRoute() {
  const { thread } = Route.useSearch()
  const navigate = useNavigate()
  useEffect(() => {
    if (thread) {
      void navigate({
        to: '/messages/$conversationId',
        params: { conversationId: thread },
        replace: true,
      })
    }
  }, [thread, navigate])
  return <MessagesPage />
}
