export const ATTENDANCE_CATEGORIES = [
  { code: 'ACR', label: 'ACR' },
  { code: 'APR', label: 'APR' },
  { code: 'AR', label: 'AR' },
  { code: 'GPN_A', label: 'GPN A' },
  { code: 'GPN_B', label: 'GPN B' },
] as const

export const attendanceMetricCode = (category: string) => `ATT_PCT_${category}`
export const piketMetricCode = (category: string) => `ATT_PCT_PIKET_${category}`
