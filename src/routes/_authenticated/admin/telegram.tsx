import { createFileRoute } from '@tanstack/react-router'
import { AdminTelegram } from '@/features/admin/telegram'

export const Route = createFileRoute('/_authenticated/admin/telegram')({
  component: AdminTelegram,
})
