import { createFileRoute } from '@tanstack/react-router'
import { AdminBookings } from '@/features/admin/bookings'

export const Route = createFileRoute('/_authenticated/admin/bookings')({
  component: AdminBookings,
})
