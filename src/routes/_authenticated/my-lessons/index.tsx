import { createFileRoute } from '@tanstack/react-router'
import { MyLessonsPage } from '@/features/lessons/my-lessons-page'

export const Route = createFileRoute('/_authenticated/my-lessons/')({
  component: MyLessonsPage,
})
