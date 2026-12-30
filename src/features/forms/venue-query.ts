import { venueSchema } from '@/lib/schema'

const point = venueSchema.pick({ lat: true, lng: true })
const decimal = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/

export function parseVenueQuery(input: string) {
  const term = input.trim().replace(/−/g, '-')
  const parts = term.split(',').map((s) => s.trim())
  if (parts.length === 2 && parts.every((s) => decimal.test(s))) {
    const result = point.safeParse({
      lat: Number(parts[0]),
      lng: Number(parts[1]),
    })
    if (result.success) return { kind: 'point', point: result.data } as const
  }
  // Catch incomplete pairs and numeric typos without rejecting street addresses.
  const looksNumeric =
    /^[+\-.,;\d\s]+$/.test(term) ||
    (parts.length > 1 &&
      (decimal.test(parts[0]) ||
        (decimal.test(parts[1]) && !/^\d{5}$/.test(parts[1])) ||
        /^[+-]?\d+\.\d+/.test(parts[0])))
  return { kind: looksNumeric ? 'invalid' : 'place' } as const
}
