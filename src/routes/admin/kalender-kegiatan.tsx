import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarPage } from '@/features/kalender-kegiatan/calendar-page'

const calendarSearch = z.object({
  date: z.iso.date().optional().catch(undefined),
  view: z.enum(['month', 'week', 'agenda']).optional().catch(undefined),
})

export const Route = createFileRoute('/admin/kalender-kegiatan')({
  validateSearch: calendarSearch,
  component: CalendarRoute,
})

function CalendarRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <CalendarPage
      date={search.date}
      view={search.view}
      onDateChange={(date) =>
        void navigate({ search: (prev) => ({ ...prev, date }), replace: true })
      }
      onViewChange={(view) =>
        void navigate({ search: (prev) => ({ ...prev, view }), replace: true })
      }
    />
  )
}
