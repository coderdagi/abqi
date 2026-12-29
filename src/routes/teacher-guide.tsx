import { createFileRoute } from '@tanstack/react-router'
import { TeacherGuidePage } from '@/features/info'

export const Route = createFileRoute('/teacher-guide')({
  component: TeacherGuidePage,
})
