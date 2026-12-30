import type { Venue } from '@/lib/schema'
import type { PositionFix } from './services'

const locationCodes = [
  'LOCATION_REQUIRED',
  'LOCATION_INACCURATE',
  'LOCATION_OUTSIDE',
  'DENIED',
  'UNAVAILABLE',
  'TIMEOUT',
] as const

export type LocationIssue = {
  code: (typeof locationCodes)[number]
  distance?: number
}

export function getLocationIssue(error: unknown): LocationIssue | undefined {
  if (typeof error !== 'object' || !error || !('message' in error)) return
  const code = locationCodes.find((value) => value === error.message)
  if (!code) return
  return error instanceof OutsideRadiusError
    ? { code, distance: error.distance }
    : { code }
}

export class OutsideRadiusError extends Error {
  readonly distance: number
  constructor(distance: number) {
    super('LOCATION_OUTSIDE')
    this.distance = distance
  }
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
  const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, a)))
  if (distance > v.radius)
    throw new OutsideRadiusError(Math.max(v.radius + 1, Math.round(distance)))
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
