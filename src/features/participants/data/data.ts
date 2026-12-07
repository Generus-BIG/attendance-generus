import { differenceInYears } from 'date-fns'
import { Users, CheckCircle, XCircle } from 'lucide-react'
import { type Participant } from '@/lib/schema'

export const statusTypes = new Map<Participant['status'], string>([
  ['active', 'bg-teal-100/30 text-teal-900 dark:text-teal-200 border-teal-200'],
  ['inactive', 'bg-neutral-300/40 border-neutral-300'],
])

export const kelompokOptions = [
  { label: 'BIG 1', value: 'BIG 1', icon: Users },
  { label: 'BIG 2', value: 'BIG 2', icon: Users },
  { label: 'Cakra', value: 'Cakra', icon: Users },
  { label: 'Limo', value: 'Limo', icon: Users },
  { label: 'Meruyung', value: 'Meruyung', icon: Users },
] as const

export const kategoriOptions = [
  { label: 'GPN A', value: 'A' },
  { label: 'GPN B', value: 'B' },
  { label: 'AR', value: 'AR' },
  { label: 'APR', value: 'APR' },
  { label: 'Paud', value: 'Paud' },
  { label: 'ACR', value: 'ACR' },
] as const

export const genderOptions = [
  { label: 'Laki-laki', value: 'L' },
  { label: 'Perempuan', value: 'P' },
] as const

export const ageGroupOptions = [
  { label: '0–5 tahun', value: '0-5', maxAge: 5 },
  { label: '6–12 tahun', value: '6-12', maxAge: 12 },
  { label: '13–17 tahun', value: '13-17', maxAge: 17 },
  { label: '18–22 tahun', value: '18-22', maxAge: 22 },
  { label: '23 tahun ke atas', value: '23+', maxAge: Infinity },
  { label: 'Usia belum diketahui', value: 'unknown', maxAge: -1 },
] as const

export function getParticipantAge(birthDate: Participant['birthDate']) {
  const today = new Date()
  return birthDate && birthDate <= today
    ? differenceInYears(today, birthDate)
    : -1
}

export function getParticipantAgeGroup(age: number) {
  return (
    ageGroupOptions.find(({ maxAge }) => age >= 0 && age <= maxAge)?.value ??
    'unknown'
  )
}

export const statusOptions = [
  { label: 'Aktif', value: 'active', icon: CheckCircle },
  { label: 'Nonaktif', value: 'inactive', icon: XCircle },
] as const
