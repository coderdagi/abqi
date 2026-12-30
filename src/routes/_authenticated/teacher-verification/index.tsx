import { createFileRoute } from '@tanstack/react-router'
import { TeacherVerificationPage } from '@/features/teacher-verification'

export const Route = createFileRoute('/_authenticated/teacher-verification/')({
  component: TeacherVerificationPage,
})
