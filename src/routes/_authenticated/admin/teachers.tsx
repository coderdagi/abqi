import { createFileRoute } from '@tanstack/react-router'
import { AdminTeachers } from '@/features/admin/teachers'

export const Route = createFileRoute('/_authenticated/admin/teachers')({
  component: AdminTeachers,
})
