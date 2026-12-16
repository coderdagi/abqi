import { createFileRoute } from '@tanstack/react-router'
import { AdminSubjects } from '@/features/admin/subjects'

export const Route = createFileRoute('/_authenticated/admin/subjects')({
  component: AdminSubjects,
})
