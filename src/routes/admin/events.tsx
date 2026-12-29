import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { EventsPage } from '@/features/events/page'

const schema = z.object({
  event: z.string().uuid().optional().catch(undefined),
  tab: z
    .enum([
      'overview',
      'people',
      'fgd',
      'games',
      'board',
      'wheel',
      'history',
      'settings',
    ])
    .optional()
    .catch(undefined),
  filter: z.string().optional().catch(undefined),
})
export const Route = createFileRoute('/admin/events')({
  validateSearch: (s) => schema.parse(s),
  component: Page,
})
function Page() {
  return <EventsPage {...Route.useSearch()} />
}
