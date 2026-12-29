import { createFileRoute } from '@tanstack/react-router'
import { VideoClassPage } from '@/features/live/video-class-page'

export const Route = createFileRoute('/_authenticated/video-class/$bookingId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { bookingId } = Route.useParams()
  return <VideoClassPage bookingId={bookingId} />
}
