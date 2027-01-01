import { createFileRoute } from '@tanstack/react-router'
import { MessageThreadPage } from '@/features/messages'

export const Route = createFileRoute(
  '/_authenticated/messages/$conversationId'
)({
  component: RouteComponent,
})

function RouteComponent() {
  const { conversationId } = Route.useParams()
  return <MessageThreadPage conversationId={conversationId} />
}
