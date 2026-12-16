import { createFileRoute } from '@tanstack/react-router'
import { AdminRides } from '@/features/admin/rides'

export const Route = createFileRoute('/_authenticated/admin/rides')({
  component: AdminRides,
})
