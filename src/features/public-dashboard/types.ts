import { type PublicDashboardVisibleSections } from '@/features/dashboard-sharing/types'
import { type CensusParticipant } from '@/features/dashboard/services/dashboard-recap.service'
import {
  type AttendanceRecord,
  type DashboardFormItem,
  type MonthlyFormRecap,
} from '@/features/dashboard/types'

export type PublicDashboardRecord = AttendanceRecord & {
  permission_description: string | null
}

export type PublicForm = Pick<DashboardFormItem, 'id' | 'title' | 'date'> & {
  categories: string[]
}

export type PublicDashboardPayload =
  | { status: 'unavailable' }
  | {
      status: 'ok'
      share: {
        id: string
        name: string
        token: string
        visibleSections: PublicDashboardVisibleSections
        displayMode: 'monthly' | 'forms'
        formMode: 'all' | 'selected'
        formIds: string[]
      }
      forms: PublicForm[]
      records: PublicDashboardRecord[]
      censusParticipants: CensusParticipant[]
      recap: MonthlyFormRecap
    }
