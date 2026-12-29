import { useRef, useState } from 'react'
import { Expand, Maximize, X, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const captures = [
  {
    id: 'absensi',
    label: 'Absensi',
    title: 'Kehadiran per kelompok',
    description:
      'Bandingkan tingkat kehadiran di dashboard Absensi. Gunakan rekap ini untuk menentukan kelompok yang perlu dihubungi.',
    file: 'absensi-dashboard',
    alt: 'Dashboard Absensi dengan rekap pertemuan, persentase per kelompok, dan kalender kehadiran.',
  },
  {
    id: 'analisis',
    label: 'Analisis',
    title: 'Capaian program desa',
    description:
      'Bandingkan capaian dengan target di Program Analytics LUPG. Periksa tren 12 bulan dan buka rincian tiap kelompok.',
    file: 'lupg-dashboard',
    alt: 'Program Analytics dengan tren 12 bulan, sensus per kategori, dan rincian kehadiran.',
  },
  {
    id: 'presentasi',
    label: 'Presentasi',
    title: 'Presentasi LUPG',
    description:
      'Pilih slide dan foto yang akan dibahas. Tampilkan langsung di LUPG atau unduh presentasi dalam format PowerPoint.',
    file: 'lupg-presentation',
    alt: 'Mode presentasi LUPG dengan sampul laporan, pilihan slide, dan tombol untuk mengunduh PowerPoint.',
  },
] as const

type Archive = (typeof captures)[number]

// Selected aggregates transcribed from the anonymous September 2026 captures.
// Keep labels as text at phone sizes and leave the original screens in the viewer.
const attendance = [
  ['Meruyung', 25],
  ['BIG 2', 17],
  ['Limo', 14],
  ['Cakra', 13],
  ['BIG 1', 8],
] as const

function Highlights({ capture }: { capture: Archive }) {
  if (capture.id === 'absensi') {
    return (
      <dl className='archive-attendance'>
        {attendance.map(([group, percent]) => (
          <div key={group}>
            <dt>{group}</dt>
            <dd>
              <span aria-hidden='true'>
                <i style={{ width: `${percent}%` }} />
              </span>
              {percent}%
            </dd>
          </div>
        ))}
      </dl>
    )
  }
  if (capture.id === 'analisis') {
    return (
      <div className='archive-program'>
        <p>Rata-rata capaian desa</p>
        <strong>36%</strong>
        <div aria-hidden='true'>
          <span />
        </div>
        <p>1 program mencapai target 80%</p>
      </div>
    )
  }
  return (
    <img
      src={`/images/landing/${capture.file}.png`}
      alt='Sampul Laporan Pembinaan Generus Desa BIG, September 2026.'
      loading='lazy'
      decoding='async'
    />
  )
}

function Capture({ capture }: { capture: Archive }) {
  const [zoomed, setZoomed] = useState(false)
  const [failed, setFailed] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const src = `/images/landing/${capture.file}.png`
  return (
    <figure className='landing-capture'>
      <Dialog onOpenChange={() => setZoomed(false)}>
        <div className='capture-detail' data-capture={capture.id}>
          <Highlights capture={capture} />
        </div>
        <figcaption>
          <span>Arsip September 2026</span>
          {failed ? (
            'Pratinjau tidak dapat dimuat.'
          ) : (
            <DialogTrigger asChild>
              <button type='button' className='capture-open'>
                <Expand aria-hidden='true' size={17} /> Tampilan lengkap
                <span className='sr-only'>, {capture.title}</span>
              </button>
            </DialogTrigger>
          )}
        </figcaption>
        <DialogContent
          className='landing-theme landing-viewer'
          showCloseButton={false}
        >
          <div className='viewer-toolbar'>
            <div>
              <DialogTitle>{capture.title}</DialogTitle>
              <DialogDescription>Arsip September 2026</DialogDescription>
            </div>
            <Button
              variant='outline'
              className='viewer-scale'
              onClick={() => {
                setZoomed(!zoomed)
                viewport.current?.focus({ preventScroll: true })
              }}
              aria-label={zoomed ? 'Sesuaikan ukuran' : 'Perbesar gambar'}
            >
              {zoomed ? (
                <Maximize aria-hidden='true' />
              ) : (
                <ZoomIn aria-hidden='true' />
              )}
              <span>{zoomed ? 'Sesuaikan' : 'Perbesar'}</span>
            </Button>
            <DialogClose asChild>
              <Button
                variant='ghost'
                size='icon'
                className='landing-icon'
                aria-label='Tutup pratinjau'
              >
                <X aria-hidden='true' />
              </Button>
            </DialogClose>
          </div>
          <div
            className='viewer-scroll'
            ref={viewport}
            role='region'
            tabIndex={0}
            aria-label='Gambar dashboard'
            data-zoomed={zoomed}
          >
            <img src={src} alt={capture.alt} onError={() => setFailed(true)} />
          </div>
          <p className='viewer-instruction'>
            {failed
              ? 'Gambar tidak dapat dimuat.'
              : zoomed
                ? 'Geser gambar atau gunakan tombol panah untuk melihat bagian lain.'
                : 'Pilih Perbesar untuk membaca rincian gambar.'}
          </p>
        </DialogContent>
      </Dialog>
    </figure>
  )
}

export function ProductPreview() {
  return (
    <section
      className='landing-recap'
      id='rekap'
      tabIndex={-1}
      aria-labelledby='recap-title'
    >
      <div className='landing-container'>
        <header>
          <h2 id='recap-title'>Rekap untuk musyawarah desa</h2>
          <p>
            Admin dan Super Admin bisa melihat kelompok yang sudah menyelesaikan
            laporan, memeriksa isian yang perlu dilengkapi, dan membandingkan
            capaian program.
          </p>
        </header>
        <Tabs defaultValue='presentasi' className='landing-tour'>
          <TabsList className='landing-tabs' aria-label='Pratinjau produk'>
            {captures.map(({ id, label }) => (
              <TabsTrigger key={id} value={id}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {captures.map((capture) => (
            <TabsContent
              value={capture.id}
              key={capture.id}
              className='landing-panel'
            >
              <div>
                <h3>{capture.title}</h3>
                <p>{capture.description}</p>
              </div>
              <Capture capture={capture} />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  )
}
