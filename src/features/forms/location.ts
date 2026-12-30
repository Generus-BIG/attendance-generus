import type { Venue } from '@/lib/schema'
import type { PositionFix } from './services'

export const locationMessages = {
  LOCATION_REQUIRED:
    'Lokasi diperlukan. Muat ulang formulir dan izinkan akses lokasi.',
  LOCATION_INACCURATE:
    'Lokasi belum akurat. Aktifkan lokasi presisi atau pindah ke ruang terbuka, lalu coba lagi.',
  LOCATION_OUTSIDE:
    'Kamu berada di luar radius kegiatan. Dekati lokasi lalu coba lagi.',
  DENIED:
    'Akses lokasi ditolak. Izinkan lokasi di pengaturan situs, lalu coba lagi.',
  UNAVAILABLE:
    'Lokasi tidak tersedia. Aktifkan GPS dan buka formulir melalui HTTPS.',
  TIMEOUT: 'Pencarian lokasi terlalu lama. Periksa sinyal GPS lalu coba lagi.',
}

export function locationMessage(error: unknown) {
  if (typeof error !== 'object' || !error || !('message' in error)) return
  const key = error.message
  if (
    typeof key === 'string' &&
    Object.prototype.hasOwnProperty.call(locationMessages, key)
  )
    return locationMessages[key as keyof typeof locationMessages]
}

export function checkFix(v: Venue, fix: PositionFix) {
  const { lat, lng, accuracy } = fix
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))
    throw new Error('LOCATION_REQUIRED')
  if (!(accuracy > 0 && accuracy <= Math.min(100, v.radius)))
    throw new Error('LOCATION_INACCURATE')
  const rad = Math.PI / 180
  const a =
    Math.sin(((lat - v.lat) * rad) / 2) ** 2 +
    Math.cos(v.lat * rad) *
      Math.cos(lat * rad) *
      Math.sin(((lng - v.lng) * rad) / 2) ** 2
  if (12742000 * Math.asin(Math.sqrt(Math.min(1, a))) > v.radius)
    throw new Error('LOCATION_OUTSIDE')
}

export async function attendancePosition(status: string, venue?: Venue | null) {
  if (status !== 'hadir' || !venue) return
  if (!navigator.geolocation) throw new Error('UNAVAILABLE')
  const fix = await new Promise<PositionFix>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
        }),
      (e) =>
        reject(
          new Error(
            e.code === 1 ? 'DENIED' : e.code === 3 ? 'TIMEOUT' : 'UNAVAILABLE'
          )
        ),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
    )
  })
  checkFix(venue, fix)
  return fix
}
