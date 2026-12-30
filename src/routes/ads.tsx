import { createFileRoute } from '@tanstack/react-router'
import { AdsPage } from '@/features/ads'

export const Route = createFileRoute('/ads')({
  component: AdsPage,
})
