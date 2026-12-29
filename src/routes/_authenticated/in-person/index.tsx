import { createFileRoute } from '@tanstack/react-router'
import { InPersonPage } from '@/features/attendance/in-person-page'

export const Route = createFileRoute('/_authenticated/in-person/')({
  component: InPersonPage,
})
