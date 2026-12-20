import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { TeachersPage } from '@/features/teachers'

/** `?subject=Physics` pre-fills the filter, `?teacher=t1` opens a profile. */
const teachersSearchSchema = z.object({
  subject: z.string().optional().catch(undefined),
  teacher: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/teachers/')({
  validateSearch: teachersSearchSchema,
  component: TeachersPage,
})
