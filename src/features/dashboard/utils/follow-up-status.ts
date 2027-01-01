import type { ParticipantMonthlyRecap } from '../types'

export const statusOptions = [
  { label: 'Alpa', value: 'Alpa' },
  { label: 'Izin', value: 'Izin' },
]

// Follow-up is per person across the selection, not per missed date.
export function followUpStatus(p: ParticipantMonthlyRecap) {
  if (p.izinCount > 0) return 'Izin'
  return p.hadirCount === 0 ? 'Alpa' : undefined
}
