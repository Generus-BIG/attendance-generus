import {
  useEffect,
  useId,
  useEffectEvent,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Venue } from '@/lib/schema'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseVenueQuery } from '../venue-query'

type Place = Pick<Venue, 'lat' | 'lng' | 'name'> & { label: string }
type Feature = {
  geometry: { coordinates: number[] }
  properties: Record<string, string>
}
const endpoint =
  import.meta.env.VITE_PHOTON_URL || 'https://photon.komoot.io/api/'

export default function VenueMap({
  draft,
  set,
  english,
}: {
  draft: Partial<Venue>
  set: Dispatch<SetStateAction<Partial<Venue> | null>>
  english: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const [term, query] = useState('')
  const errorId = useId()
  const parsed = parseVenueQuery(term)
  const invalid = parsed.kind === 'invalid'
  const error = english
    ? 'Invalid coordinates. Enter latitude (−90 to 90), then longitude (−180 to 180). Example: -6.3752176, 106.7889728'
    : 'Koordinat tidak valid. Masukkan lintang (−90 hingga 90), lalu bujur (−180 hingga 180). Contoh: -6.3752176, 106.7889728'
  const [places, show] = useState<Place[]>([])
  const [state, report] = useState<'idle' | 'loading' | 'empty' | 'error'>(
    'idle'
  )
  const [tileError, failed] = useState(false)
  const { lat, lng, radius } = draft
  const pin = useEffectEvent((point: L.LatLng) => {
    query('')
    show([])
    report('idle')
    const { lat, lng } = point.wrap()
    if (Math.abs(lat) <= 90) set((prev) => prev && { ...prev, lat, lng })
  })
  useEffect(() => {
    const el = host.current!
    const view = L.map(el, { scrollWheelZoom: false }).setView(
      [-6.35, 106.8],
      11
    )
    map.current = view
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    })
      .on('tileerror', () => failed(true))
      .on('tileload', () => failed(false))
      .addTo(view)
    view.on('click', (e) => pin(e.latlng))
    view.on('keydown', (e) => {
      if (e.originalEvent.key === 'Enter') {
        e.originalEvent.preventDefault()
        pin(view.getCenter())
      }
    })
    const resize = new ResizeObserver(() => view.invalidateSize())
    resize.observe(el)
    return () => {
      resize.disconnect()
      view.remove()
      map.current = null
    }
  }, [])
  useEffect(() => {
    const view = map.current
    if (!view || lat === undefined || lng === undefined) return
    const center: L.LatLngTuple = [lat, lng]
    const area = L.circle(center, {
      radius: radius && radius > 0 && radius <= 100000 ? radius : 1,
      color: '#1067aa',
      weight: 2,
      interactive: false,
    }).addTo(view)
    const dot = L.circleMarker(center, {
      radius: 7,
      color: 'white',
      fillColor: '#10548c',
      fillOpacity: 1,
      interactive: false,
    }).addTo(view)
    const zoom = view.getBoundsZoom(area.getBounds(), false, L.point(40, 40))
    view.setView(center, Math.min(18, zoom), { animate: false })
    return () => {
      area.remove()
      dot.remove()
    }
  }, [lat, lng, radius])
  function selectPoint(point: Pick<Venue, 'lat' | 'lng'>) {
    set((prev) => prev && { ...prev, ...point })
    // Recenter even when the user panned away and re-entered the same pin.
    map.current?.panTo(point, { animate: false })
    query('')
    show([])
    report('idle')
  }
  async function search() {
    if (!term.trim() || state === 'loading') return
    if (parsed.kind === 'point') return selectPoint(parsed.point)
    if (invalid) return
    report('loading')
    show([])
    try {
      const url = new URL(endpoint)
      url.searchParams.set('q', term.trim())
      url.searchParams.set('limit', '5')
      const res = await fetch(url, {
        signal: AbortSignal.timeout(9000),
        credentials: 'omit',
      })
      if (!res.ok) throw Error()
      const { features } = (await res.json()) as { features: Feature[] }
      const results = features
        .map(
          ({
            geometry: {
              coordinates: [lng, lat],
            },
            properties: p,
          }) => {
            const label = [p.name, p.street, p.city, p.state, p.country]
              .filter(Boolean)
              .join(', ')
            return { lat, lng, label, name: (p.name || label).slice(0, 100) }
          }
        )
        .filter(
          (p) => p.name && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180
        )
      show(results)
      report(results.length ? 'idle' : 'empty')
    } catch {
      report('error')
    }
  }
  const hint = english ? 'Place or coordinates' : 'Tempat atau koordinat'
  return (
    <>
      <div className='flex gap-2'>
        <Input
          aria-label={hint}
          placeholder={hint}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          ref={(el) => {
            el?.setCustomValidity(invalid ? error : '')
          }}
          value={term}
          disabled={state === 'loading'}
          onPaste={(e) => {
            const value = e.clipboardData.getData('text').trim()
            const pasted = parseVenueQuery(value)
            if (pasted.kind === 'point') {
              e.preventDefault()
              selectPoint(pasted.point)
            } else if (pasted.kind === 'invalid' && value.includes(',')) {
              e.preventDefault()
              query(value)
              show([])
              report('idle')
            }
          }}
          onChange={(e) => {
            const value = e.target.value
            query(value)
            show([])
            report('idle')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void search()
            }
          }}
        />
        <Button
          variant='outline'
          type='button'
          disabled={!term.trim() || invalid || state === 'loading'}
          onClick={search}
        >
          {state === 'loading'
            ? '…'
            : parsed.kind === 'point'
              ? english
                ? 'Set pin'
                : 'Pilih titik'
              : english
                ? 'Search'
                : 'Cari'}
        </Button>
      </div>
      {invalid && (
        <p id={errorId} role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      )}
      {state === 'empty' && (
        <p role='status'>
          {english ? 'No places found.' : 'Tempat tidak ditemukan.'}
        </p>
      )}
      {state === 'error' && (
        <p role='alert'>
          {english
            ? 'Search unavailable. Select a pin.'
            : 'Pencarian gagal. Pilih titik di peta.'}
        </p>
      )}
      {places.map((p, i) => (
        <button
          type='button'
          key={i}
          className='block min-h-11 w-full rounded px-2 text-left text-sm hover:bg-muted'
          onClick={() => {
            set({ ...draft, lat: p.lat, lng: p.lng, name: p.name })
            query('')
            show([])
          }}
        >
          {p.label}
        </button>
      ))}
      <div className='relative isolate z-0'>
        <div
          ref={host}
          className='h-60 rounded-lg'
          aria-label={english ? 'Venue map' : 'Peta lokasi'}
        />
        <span
          aria-hidden
          className='pointer-events-none absolute inset-0 z-[500] grid place-items-center text-xl text-black'
        >
          +
        </span>
      </div>
      <p className='text-xs text-muted-foreground' role='status'>
        {tileError
          ? english
            ? 'Map unavailable. Try search.'
            : 'Peta tidak tersedia. Gunakan pencarian.'
          : english
            ? 'Tap the map or use arrow keys and Enter to pin the center.'
            : 'Ketuk peta atau gunakan tombol panah lalu Enter untuk memilih titik tengah.'}{' '}
        {lat !== undefined && lng !== undefined && (
          <strong>
            {lat}, {lng}
          </strong>
        )}
      </p>
    </>
  )
}
