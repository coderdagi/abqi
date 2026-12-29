import { createFileRoute } from '@tanstack/react-router'
import { StudentGuidePage } from '@/features/info'

export const Route = createFileRoute('/student-guide')({
  component: StudentGuidePage,
})
