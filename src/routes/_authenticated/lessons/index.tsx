import { createFileRoute } from '@tanstack/react-router'
import { LessonsPage } from '@/features/lessons'

export const Route = createFileRoute('/_authenticated/lessons/')({
  component: LessonsPage,
})
