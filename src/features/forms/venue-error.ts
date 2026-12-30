export function missingVenueColumn(error: unknown) {
  if (
    !error ||
    typeof error !== 'object' ||
    !('code' in error) ||
    !('message' in error)
  )
    return false
  return (
    (error.code === 'PGRST204' || error.code === '42703') &&
    typeof error.message === 'string' &&
    /\bvenue\b/i.test(error.message)
  )
}

export function venueMigrationMessage(english: boolean) {
  return english
    ? 'Attendance radius is unavailable. Ask the database administrator to apply the attendance_radius migration or refresh the API schema cache.'
    : 'Radius kehadiran belum tersedia. Minta pengelola database menerapkan migrasi attendance_radius atau memuat ulang cache skema API.'
}
