import { useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowUp,
  ArrowUpRight,
  CirclePlay,
  Menu,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { useTheme } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { ProductPreview } from './components/product-preview'
import { Workflow } from './components/workflow'
import { WorkspaceDemos } from './components/workspace-demos'
import './landing.css'

const navigation = [
  { label: 'Alur kerja', href: '#alur-kerja' },
  { label: 'Absensi', href: '#absensi' },
  { label: 'LUPG', href: '#lupg' },
  { label: 'Tanya jawab', href: '#tanya-jawab' },
]

const questions = [
  {
    question: 'Siapa yang bisa masuk ke dashboard?',
    answer:
      'Gunakan akun yang diberikan oleh pengurus Desa BIG. Admin dan Super Admin dapat meninjau data lintas kelompok. Team Manager mengelola peserta, kehadiran, dan laporan bulanan kelompoknya sendiri.',
  },
  {
    question: 'Mengapa menu di akun saya berbeda?',
    answer:
      'Menu mengikuti peran dan kelompok yang ditugaskan. Member hanya dapat melihat data Absensi. Akun MT khusus untuk PHQ, APR Intensif, dan AR Intensif di kelompoknya. Jika penugasan Anda keliru, hubungi pengurus Desa BIG.',
  },
  {
    question: 'Apakah peserta perlu akun untuk mengisi absensi?',
    answer:
      'Tidak. Buka tautan formulir yang dibagikan untuk pertemuan tersebut selagi formulir masih aktif. Jika tautan sudah ditutup atau nama Anda belum terdaftar, hubungi pengurus kelompok.',
  },
  {
    question: 'Apakah data Absensi otomatis mengisi laporan LUPG?',
    answer:
      'Sensus Generus mengikuti data peserta aktif yang masuk perhitungan sensus. Status hadir atau izin tidak mengubah jumlah peserta. Tim kelompok tetap mengisi jumlah pendidik MT dan MS, data kehadiran, capaian program, dan bagian laporan lainnya.',
  },
  {
    question: 'Bagaimana jika laporan yang sudah selesai perlu diperbaiki?',
    answer:
      'Buka Laporan Bulanan untuk kelompok dan bulan yang sesuai. Anda masih bisa memperbaiki laporan berstatus Selesai selama tidak terkunci. Jika tertulis Terkunci, hubungi admin untuk membuka kuncinya.',
  },
  {
    question: 'Bagaimana cara membawa rekap ke musyawarah?',
    answer:
      'Di menu Presentasi LUPG, pilih periode dan slide yang ingin dibahas. Tampilkan langsung atau unduh sebagai file PowerPoint (.pptx). Pengguna yang berwenang juga bisa membagikan tautan presentasi hanya untuk dilihat.',
  },
]

function Brand() {
  return (
    <a
      href='#top'
      className='landing-brand'
      aria-label='Generus Desa BIG, kembali ke atas'
    >
      <img
        src='/images/landing/generus-desa-big.png'
        width={466}
        height={393}
        alt=''
      />
      <span>
        Generus <span>Desa BIG</span>
      </span>
    </a>
  )
}

function DashboardLink({ compact = false }: { compact?: boolean }) {
  const signedIn = useAuthStore((state) => Boolean(state.auth.accessToken))
  const label = signedIn ? 'Buka dashboard' : 'Masuk ke dashboard'
  return (
    <Button
      asChild
      className={compact ? 'landing-button landing-compact' : 'landing-button'}
    >
      <Link to='/admin' preload={false}>
        {compact ? (signedIn ? 'Dashboard' : 'Masuk') : label}
        <ArrowUpRight aria-hidden='true' />
      </Link>
    </Button>
  )
}

function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const followingLink = useRef(false)
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <header className='landing-header'>
      <div className='landing-container landing-header-inner'>
        <Brand />
        <nav className='landing-navigation' aria-label='Navigasi utama'>
          {navigation.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className='landing-tools'>
          <Button
            variant='ghost'
            size='icon'
            className='landing-icon'
            aria-label={isDark ? 'Gunakan tema terang' : 'Gunakan tema gelap'}
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
          >
            {isDark ? <Sun aria-hidden='true' /> : <Moon aria-hidden='true' />}
          </Button>
          <DashboardLink compact />
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                variant='ghost'
                size='icon'
                className='landing-icon landing-menu-trigger'
                aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
              >
                {menuOpen ? (
                  <X aria-hidden='true' />
                ) : (
                  <Menu aria-hidden='true' />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className='landing-theme landing-menu'
              align='end'
              sideOffset={10}
              aria-label='Menu'
              onCloseAutoFocus={(event) => {
                if (followingLink.current) event.preventDefault()
                followingLink.current = false
              }}
            >
              <nav aria-label='Navigasi utama'>
                {navigation.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      followingLink.current = true
                      setMenuOpen(false)
                    }}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </header>
  )
}

function Hero() {
  const { resolvedTheme } = useTheme()
  const scene = resolvedTheme === 'dark' ? 'malam' : 'pagi'

  return (
    <section className='landing-hero' aria-labelledby='landing-title'>
      <picture>
        <source
          media='(max-width: 800px)'
          srcSet={`/images/landing/desa-${scene}-kecil.webp`}
        />
        <img
          key={scene}
          src={`/images/landing/desa-${scene}.webp`}
          alt=''
          width={1774}
          height={887}
          fetchPriority='high'
        />
      </picture>
      <svg className='landing-birds' viewBox='0 0 158 82' aria-hidden='true'>
        <path d='M5 58q10-7 20 1 8-12 25-9-17 1-24 15Q15 54 5 58Z' />
        <path d='M51 23q11-5 20 3 12-12 27-8-18 1-27 14-7-11-20-9Z' />
        <path d='M113 49q10-3 16 3 6-8 17-8-10 2-17 12-6-6-16-7Z' />
      </svg>
      <div className='landing-container'>
        <h1 id='landing-title'>
          Dari daftar hadir
          <br /> ke rekap desa.
        </h1>
        <p>
          Tim kelompok mencatat kehadiran di <strong>Absensi Generus</strong>.
          Pengurus Desa BIG meninjau laporan bulanan dan capaian program di{' '}
          <strong>LUPG</strong>.
        </p>
        <div className='landing-actions'>
          <DashboardLink />
          <Button
            asChild
            variant='outline'
            className='landing-button landing-demo-link'
          >
            <a href='#absensi'>
              <CirclePlay aria-hidden='true' />
              Coba demo
            </a>
          </Button>
        </div>
      </div>
    </section>
  )
}

function Questions() {
  return (
    <section
      id='tanya-jawab'
      tabIndex={-1}
      className='landing-container landing-questions'
      aria-labelledby='questions-title'
    >
      <div>
        <h2 id='questions-title'>Tanya jawab</h2>
        <p>
          Belum punya akun? Hubungi pengurus Desa BIG untuk mendapatkan akses.
        </p>
      </div>
      <div className='landing-faq'>
        {questions.map(({ question, answer }) => (
          <details key={question}>
            <summary>
              {question}
              <Plus aria-hidden='true' />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export function LandingPage() {
  return (
    <div id='top' className='landing-theme landing-page'>
      <a href='#konten' className='landing-skip'>
        Lewati ke konten
      </a>
      <LandingHeader />
      <main id='konten' tabIndex={-1}>
        <Hero />
        <div id='ruang-kerja' tabIndex={-1}>
          <Workflow />
          <WorkspaceDemos />
          <ProductPreview />
        </div>
        <Questions />
        <section
          className='landing-container landing-access'
          aria-labelledby='access-title'
        >
          <img
            src='/images/landing/musyawarah.webp'
            alt=''
            width={1080}
            height={720}
            loading='lazy'
            decoding='async'
          />
          <div>
            <h2 id='access-title'>
              Buka ruang kerja
              <br />
              Generus Desa BIG.
            </h2>
            <p>
              Masuk dengan akun Anda untuk melanjutkan pekerjaan bersama tim
              kelompok dan pengurus desa.
            </p>
            <DashboardLink />
          </div>
        </section>
      </main>
      <footer className='landing-container landing-footer'>
        <Brand />
        <a href='#top'>
          Kembali ke atas <ArrowUp size={18} aria-hidden='true' />
        </a>
      </footer>
    </div>
  )
}
