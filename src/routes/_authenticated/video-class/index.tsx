import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { VideoClassPage } from '@/features/live/video-class-page'

const videoClassSearchSchema = z.object({
  room: z.string().optional().catch(undefined),
  title: z.string().optional().catch(undefined),
  subject: z.string().optional().catch(undefined),
  host: z.string().optional().catch(undefined),
  mode: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/video-class/')({
  validateSearch: videoClassSearchSchema,
  component: RouteComponent,
})

function RouteComponent() {
  const search = Route.useSearch()
  return <VideoClassPage broadcast={search} />
}
