import { createFileRoute } from '@tanstack/react-router'
import { PublicTeacherProfile } from '@/features/public-profile'

export const Route = createFileRoute('/t/$slug')({
  component: RouteComponent,
})

function RouteComponent() {
  const { slug } = Route.useParams()
  return <PublicTeacherProfile key={slug} slug={slug} />
}
