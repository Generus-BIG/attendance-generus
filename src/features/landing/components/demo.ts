// Fictional, active participants in one group. No names or records from the app.
const participants = [
  { name: 'Nadia', category: 'AR' },
  { name: 'Rafi', category: 'APR' },
  { name: 'Salma', category: 'GPN A' },
  { name: 'Ilham', category: 'AR' },
]

export type Status = 'Hadir' | 'Izin'

export const initialMeeting: Status[] = ['Hadir', 'Izin', 'Hadir']

export function meetingSummary(statuses: Status[]) {
  const roster = participants.slice(0, statuses.length)
  const present = statuses.filter((status) => status === 'Hadir').length
  return {
    roster,
    present,
    excused: roster.length - present,
    nextParticipant: participants[roster.length],
  }
}
