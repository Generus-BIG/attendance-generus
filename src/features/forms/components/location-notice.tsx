import type { Venue } from '@/lib/schema'

export function LocationNotice({
  status,
  venue,
  submitting,
}: {
  status?: string
  venue?: Venue | null
  submitting: boolean
}) {
  if (status !== 'hadir' || !venue) return null
  return (
    <p className='text-sm leading-relaxed text-muted-foreground' role='status'>
      {submitting ? (
        'Memeriksa lokasi dan menyimpan absensi…'
      ) : (
        <>
          Saat dikirim, lokasi diperiksa dalam radius {venue.radius} m dari{' '}
          {venue.name}. Koordinat tidak disimpan di data absensi.
        </>
      )}
    </p>
  )
}
