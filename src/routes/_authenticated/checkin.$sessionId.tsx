import { createFileRoute } from '@tanstack/react-router'
import { LessonCheckin } from '@/features/attendance/checkin'

export const Route = createFileRoute('/_authenticated/checkin/$sessionId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { sessionId } = Route.useParams()
  return <LessonCheckin sessionId={sessionId} />
}
