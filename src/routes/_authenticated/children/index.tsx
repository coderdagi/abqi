import { createFileRoute } from '@tanstack/react-router'
import { ChildrenPage } from '@/features/children'

export const Route = createFileRoute('/_authenticated/children/')({
  component: ChildrenPage,
})
