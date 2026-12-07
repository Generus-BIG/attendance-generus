import { lazy, Suspense } from 'react'
import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { useAuthStore } from '@/stores/auth-store'
import { MonthlyReportsList } from '@/features/lupg/monthly-reports'
import { isCalendarMonthKey } from '@/features/lupg/utils/month-utils'

const MonthlyReportReview = lazy(
  () => import('@/features/lupg/monthly-reports/review')
)

const searchSchema = z.object({
  month: z
    .string()
    .refine(isCalendarMonthKey, 'Format bulan harus YYYY-MM')
    .optional(),
})

export const Route = createFileRoute('/admin/lupg/reports/')({
  component: ReportsIndex,
  validateSearch: searchSchema,
})

function ReportsIndex() {
  const { month } = Route.useSearch()
  const role = useAuthStore((state) => state.auth.role)
  if (role !== 'admin' && role !== 'super_admin') return <MonthlyReportsList />
  return (
    <Suspense
      fallback={
        <p role='status' className='p-6 text-sm text-muted-foreground'>
          Memuat review laporan…
        </p>
      }
    >
      <MonthlyReportReview selectedMonth={month} />
    </Suspense>
  )
}
