import { createFileRoute } from '@tanstack/react-router'
import { LearningPreview } from '@/features/learning'

export const Route = createFileRoute('/_authenticated/learn')({
  component: LearningPreview,
})
