import { createFileRoute } from '@tanstack/react-router'
import { FaqPage } from '@/features/info'

export const Route = createFileRoute('/faq')({
  component: FaqPage,
})
