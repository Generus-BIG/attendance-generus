import { parseISO } from 'date-fns'
import { supabase } from '@/lib/supabase'
import {
  DEFAULT_PUBLIC_DASHBOARD_SECTIONS,
  type PublicDashboardVisibleSections,
} from '@/features/dashboard-sharing/types'
import {
  aggregateMonthlyRecap,
  type CensusParticipant,
} from '@/features/dashboard/services/dashboard-recap.service'
import {
  type PublicDashboardPayload,
  type PublicDashboardRecord,
  type PublicForm,
} from './types'

type RpcPayload = {
  status: 'ok' | 'unavailable'
  share?: {
    id: string
    name: string
    token: string
    visibleSections?: Partial<PublicDashboardVisibleSections>
    displayMode?: 'monthly' | 'forms'
    formMode: 'all' | 'selected'
    formIds?: string[]
  }
  forms?: PublicForm[]
  records?: PublicDashboardRecord[]
  censusParticipants?: CensusParticipant[]
}

// Fixed event forms may be created early and receive late check-ins. Use the
// busiest Jakarta day per form for the calendar, retaining actual log times.
export function withEventDates(records: PublicDashboardRecord[]) {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' })
  const counts = new Map<string, Map<string, number>>()
  const dates = new Map<string, string>()
  for (const record of records) {
    if (record.is_pending || record.is_khusus) continue
    const id = record.form_id
    const date = day.format(new Date(record.timestamp))
    const days = counts.get(id) ?? new Map<string, number>()
    counts.set(id, days)
    const count = (days.get(date) ?? 0) + 1
    days.set(date, count)
    const best = dates.get(id)
    const max = best ? (days.get(best) ?? 0) : 0
    if (!best || count > max || (count === max && date < best))
      dates.set(id, date)
  }
  return records.map((record) => ({
    ...record,
    meetingDate: dates.get(record.form_id),
  }))
}

export async function fetchPublicDashboardPayload(
  token: string,
  monthKey: string
): Promise<PublicDashboardPayload> {
  const { data, error } = await supabase.rpc('get_public_dashboard_payload', {
    p_token: token,
    p_month: monthKey,
  })

  if (error) throw error

  const payload = data as RpcPayload | null
  if (!payload || payload.status !== 'ok' || !payload.share) {
    return { status: 'unavailable' }
  }

  const visibleSections = {
    ...DEFAULT_PUBLIC_DASHBOARD_SECTIONS,
    ...(payload.share.visibleSections ?? {}),
  }
  const rawRecords = payload.records ?? []
  const censusParticipants = payload.censusParticipants ?? []
  const forms = payload.forms ?? []
  const displayMode = payload.share.displayMode ?? 'monthly'
  const records =
    displayMode === 'forms' ? withEventDates(rawRecords) : rawRecords
  const recap = aggregateMonthlyRecap(
    records,
    parseISO(`${monthKey}-01`),
    censusParticipants,
    { forms }
  )

  return {
    status: 'ok',
    share: {
      id: payload.share.id,
      name: payload.share.name,
      token: payload.share.token,
      visibleSections,
      displayMode,
      formMode: payload.share.formMode,
      formIds: payload.share.formIds ?? [],
    },
    forms,
    records,
    censusParticipants,
    recap,
  }
}
