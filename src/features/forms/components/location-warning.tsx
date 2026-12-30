import { MapPinOff, NavigationOff, RefreshCw } from 'lucide-react'
import type { Venue } from '@/lib/schema'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog'
import type { LocationIssue } from '../location'

const meters = new Intl.NumberFormat('id-ID', { style: 'unit', unit: 'meter' })

const guidance: Record<LocationIssue['code'], string> = {
  DENIED:
    'Akses lokasi diblokir. Buka pengaturan situs di browser, pilih Lokasi, lalu pilih Izinkan.',
  LOCATION_INACCURATE:
    'Lokasi belum cukup akurat. Aktifkan lokasi presisi atau pindah ke tempat terbuka, lalu cek lagi.',
  LOCATION_REQUIRED:
    'Lokasi diperlukan untuk memilih Hadir. Izinkan akses lokasi di browser, lalu cek lagi.',
  UNAVAILABLE:
    'Lokasi tidak tersedia. Aktifkan layanan lokasi di perangkatmu dan izinkan browser mengakses lokasi.',
  TIMEOUT:
    'Lokasi belum ditemukan. Pindah ke tempat dengan sinyal GPS yang lebih baik, lalu cek lagi.',
  LOCATION_OUTSIDE:
    'Dekati lokasi kegiatan. Kalau sudah di sana, aktifkan lokasi presisi dan cek lagi.',
}

export function LocationWarning({
  venue,
  error,
  submitRef,
  close,
  retry,
}: {
  venue?: Venue | null
  submitRef: React.RefObject<HTMLButtonElement | null>
  error?: LocationIssue
  close: () => void
  retry: () => void
}) {
  if (!error) return null
  const { code, distance } = error
  const outside = code === 'LOCATION_OUTSIDE'
  const Icon = code === 'DENIED' ? NavigationOff : MapPinOff
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          submitRef.current?.focus()
        }}
        className='max-h-[90dvh] overflow-y-auto rounded-2xl p-5 motion-reduce:animate-none sm:max-w-sm sm:p-6'
      >
        <div className='grid size-11 place-items-center rounded-full bg-muted text-foreground'>
          <Icon size={22} aria-hidden />
        </div>
        <AlertDialogTitle className='text-xl leading-tight font-semibold tracking-tight'>
          Absensi belum terkirim
        </AlertDialogTitle>
        <AlertDialogDescription
          asChild
          className='text-[15px] leading-relaxed text-foreground/90'
        >
          <div className='space-y-4'>
            {outside && (
              <>
                <p>
                  Lokasimu terdeteksi di luar area absensi
                  {venue && (
                    <>
                      {' '}
                      untuk{' '}
                      <strong className='wrap-anywhere text-foreground'>
                        {venue.name}
                      </strong>
                    </>
                  )}
                  .
                </p>
                {venue && (
                  <dl className='grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-y py-3 text-sm'>
                    {distance !== undefined && (
                      <>
                        <dt>Perkiraan jarakmu</dt>
                        <dd className='text-right font-semibold text-foreground tabular-nums'>
                          {meters.format(distance)}
                        </dd>
                      </>
                    )}
                    <dt>Batas jarak</dt>
                    <dd className='text-right font-semibold text-foreground tabular-nums'>
                      {meters.format(venue.radius)}
                    </dd>
                  </dl>
                )}
              </>
            )}
            <p>{guidance[code]}</p>
          </div>
        </AlertDialogDescription>
        <div className='mt-1 flex flex-wrap-reverse gap-2'>
          <AlertDialogCancel className='h-11 grow rounded-xl'>
            Kembali
          </AlertDialogCancel>
          <AlertDialogAction className='h-11 grow rounded-xl' onClick={retry}>
            <RefreshCw aria-hidden />
            Cek lokasi &amp; kirim
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
