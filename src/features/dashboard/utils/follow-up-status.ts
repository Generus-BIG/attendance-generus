import type { ParticipantMonthlyRecap } from '../types'

export const statusOptions = [
  { label: 'Alpa', value: 'Alpa' },
  { label: 'Izin', value: 'Izin' },
]

export function followUpStatuses(p: ParticipantMonthlyRecap, meetings: number) {
  const alpa = (p.eligibleMeetings ?? meetings) - p.hadirCount - p.izinCount
  const statuses: string[] = []
  if (alpa > 0) statuses.push('Alpa')
  if (p.izinCount > 0) statuses.push('Izin')
  return statuses
}
