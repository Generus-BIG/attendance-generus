import { lazy, Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { useVenue } from '../use-venue'
import { missingVenueColumn, venueMigrationMessage } from '../venue-error'

const VenueMap = lazy(() => import('./venue-map'))

export function VenueField({
  field,
  english = false,
  disabled,
}: {
  field: ReturnType<typeof useVenue>
  english?: boolean
  disabled: boolean
}) {
  const { draft, set, schema } = field
  return (
    <fieldset disabled={disabled} className='min-w-0 space-y-3'>
      <label className='flex min-h-11 items-center justify-between gap-3 text-sm font-medium'>
        {english ? 'Attendance radius' : 'Radius kehadiran'}
        <Switch
          checked={!!draft}
          onCheckedChange={(on) => set(on ? { radius: 100 } : null)}
        />
      </label>
      {draft && schema.isPending && (
        <p role='status' className='text-sm text-muted-foreground'>
          {english ? 'Checking radius support…' : 'Memeriksa dukungan radius…'}
        </p>
      )}
      {draft && schema.isError && (
        <div className='space-y-2'>
          <p className='text-sm text-destructive' role='alert'>
            {missingVenueColumn(schema.error)
              ? venueMigrationMessage(english)
              : english
                ? 'Unable to check radius support. Please retry.'
                : 'Gagal memeriksa dukungan radius. Silakan coba lagi.'}
          </p>
          <Button
            type='button'
            variant='outline'
            disabled={schema.isFetching}
            onClick={() => void schema.refetch()}
          >
            {english ? 'Retry' : 'Coba lagi'}
          </Button>
        </div>
      )}
      {draft && schema.isSuccess && (
        <>
          <p className='text-sm text-muted-foreground'>
            {english
              ? 'Only Hadir requires location. The venue and pin are public.'
              : 'Hanya Hadir yang memerlukan lokasi. Nama dan titik lokasi bersifat publik.'}
          </p>
          <Suspense fallback={<p role='status'>Memuat peta…</p>}>
            <VenueMap english={english} draft={draft} set={set} />
          </Suspense>
          <div className='grid grid-cols-[minmax(0,1fr)_7rem] gap-3'>
            <label className='space-y-2 text-sm'>
              {english ? 'Venue name' : 'Nama lokasi'}
              <Input
                required
                maxLength={100}
                value={draft.name ?? ''}
                onChange={(e) => set({ ...draft, name: e.target.value })}
              />
            </label>
            <label className='space-y-2 text-sm'>
              Radius (m)
              <Input
                required
                type='number'
                min={1}
                max={100000}
                step={1}
                value={draft.radius ?? ''}
                onChange={(e) =>
                  set({
                    ...draft,
                    radius: e.target.value ? e.target.valueAsNumber : undefined,
                  })
                }
              />
            </label>
          </div>
          {!field.valid && (
            <p className='text-sm text-muted-foreground'>
              {english
                ? 'Select a pin, name the venue and set a radius of 1–100,000 m.'
                : 'Pilih titik, isi nama lokasi dan radius 1–100.000 m.'}
            </p>
          )}
        </>
      )}
    </fieldset>
  )
}
