import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Approvals } from '@/features/approvals'

const approvalsSearchSchema = z.object({
  tab: z
    .string()
    .refine((tab) => ['sync', 'pending', 'history', 'unmatched'].includes(tab))
    .optional()
    .catch(undefined),
  run: z.string().optional(),
})

export const Route = createFileRoute('/admin/approvals/')({
  validateSearch: approvalsSearchSchema,
  component: Approvals,
})
