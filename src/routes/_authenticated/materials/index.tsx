import { createFileRoute } from '@tanstack/react-router'
import { MaterialsPage } from '@/features/materials'

export const Route = createFileRoute('/_authenticated/materials/')({
  component: MaterialsPage,
})
