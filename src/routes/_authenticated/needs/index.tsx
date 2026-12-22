import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { NeedsPage } from '@/features/needs'

/** `?subject=Vocal%20%26%20singing` pre-filters, `?need=need-1` opens a request. */
const needsSearchSchema = z.object({
  subject: z.string().optional().catch(undefined),
  need: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/needs/')({
  validateSearch: needsSearchSchema,
  component: NeedsPage,
})
