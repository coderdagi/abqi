import { createFileRoute } from '@tanstack/react-router'
import { AdminPayouts } from '@/features/admin/payouts'

export const Route = createFileRoute('/_authenticated/admin/payouts')({
  component: AdminPayouts,
})
