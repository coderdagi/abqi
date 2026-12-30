import { createFileRoute } from '@tanstack/react-router'
import { AdDetailPage } from '@/features/ads'

export const Route = createFileRoute('/ad/$adId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { adId } = Route.useParams()
  return <AdDetailPage key={adId} adId={adId} />
}
