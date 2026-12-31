import { useState } from 'react'
import {
  ArrowDown,
  Check,
  Clock3,
  Minus,
  Plus,
  RotateCcw,
  UserPlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { initialMeeting, meetingSummary, type Status } from './demo'

function DemoHeader({
  title,
  onReset,
}: {
  title: string
  onReset: () => void
}) {
  return (
    <header className='demo-header'>
      <div>
        <span>Data contoh</span>
        <h3>{title}</h3>
      </div>
      <Button
        variant='ghost'
        className='demo-reset'
        onClick={onReset}
        aria-label={`Atur ulang ${title.toLowerCase()}`}
      >
        <RotateCcw aria-hidden='true' /> <span>Atur ulang</span>
      </Button>
    </header>
  )
}

function CensusDemo({ participants }: { participants: number }) {
  const [educators, setEducators] = useState({ MT: 1, MS: 1 })
  const total = participants + educators.MT + educators.MS
  return (
    <section
      id='lupg'
      tabIndex={-1}
      className='landing-workspace'
      aria-labelledby='lupg-title'
    >
      <div className='landing-copy'>
        <p className='landing-workspace-name'>LUPG</p>
        <h2 id='lupg-title'>Apa yang perlu diisi tiap bulan?</h2>
        <p>
          Sensus Generus mengikuti daftar peserta di Absensi. Tim kelompok
          mengisi jumlah pendidik, kehadiran, dan capaian program sebelum
          menandai laporan bulanan sebagai selesai.
        </p>
        <p>
          Di Kelompok Melati, peserta yang izin tetap masuk sensus. Coba ubah
          jumlah pendidik MT atau MS untuk melihat pengaruhnya pada total
          sensus.
        </p>
      </div>
      <div className='demo-folder'>
        <div className='demo-paper'>
          <DemoHeader
            title='Sensus Kelompok Melati'
            onReset={() => setEducators({ MT: 1, MS: 1 })}
          />
          <div className='demo-row demo-participants'>
            <div>
              Generus<small>Dari data peserta Absensi</small>
            </div>
            <strong>{participants}</strong>
          </div>
          {(['MT', 'MS'] as const).map((role) => (
            <div className='demo-row' key={role}>
              <span>Pendidik {role}</span>
              <div className='demo-stepper'>
                <Button
                  variant='ghost'
                  size='icon'
                  aria-label={`Kurangi pendidik ${role}`}
                  disabled={educators[role] === 0}
                  onClick={() =>
                    setEducators({ ...educators, [role]: educators[role] - 1 })
                  }
                >
                  <Minus aria-hidden='true' />
                </Button>
                <strong>{educators[role]}</strong>
                <Button
                  variant='ghost'
                  size='icon'
                  aria-label={`Tambah pendidik ${role}`}
                  disabled={educators[role] === 99}
                  onClick={() =>
                    setEducators({ ...educators, [role]: educators[role] + 1 })
                  }
                >
                  <Plus aria-hidden='true' />
                </Button>
              </div>
            </div>
          ))}
          <div className='demo-summary' role='status' aria-atomic='true'>
            <span>Total sensus</span>
            <span className='sr-only'>
              {participants} generus, {educators.MT} pendidik MT, {educators.MS}{' '}
              pendidik MS.
            </span>
            <strong>{total} orang</strong>
          </div>
        </div>
      </div>
      <a className='landing-next' href='#rekap'>
        Lihat rekap desa <ArrowDown size={18} aria-hidden='true' />
      </a>
    </section>
  )
}

export function WorkspaceDemos() {
  const [statuses, setStatuses] = useState(initialMeeting)
  const { roster, present, excused, nextParticipant } = meetingSummary(statuses)

  function record(index: number, status: Status) {
    setStatuses((current) =>
      current.map((value, i) => (i === index ? status : value))
    )
  }

  return (
    <div className='landing-container landing-demos'>
      <section
        id='absensi'
        tabIndex={-1}
        className='landing-workspace'
        aria-labelledby='absensi-title'
      >
        <div className='landing-copy'>
          <p className='landing-workspace-name'>Absensi Generus</p>
          <h2 id='absensi-title'>Siapa yang hadir hari ini?</h2>
          <p>
            Kelola daftar peserta dan catat kehadiran tiap pertemuan. Peserta
            juga bisa mengisi formulir aktif lewat tautan tanpa perlu akun.
          </p>
          <p>
            Pilih Hadir atau Izin, lalu coba tambahkan peserta. Perubahan di
            demo ini tidak disimpan.
          </p>
        </div>
        <div className='demo-register'>
          <div className='demo-paper'>
            <DemoHeader
              title='Absensi Kelompok Melati'
              onReset={() => setStatuses(initialMeeting)}
            />
            {roster.map(({ name, category }, index) => (
              <div
                className='demo-row demo-roster'
                key={name}
                data-added={index >= initialMeeting.length || undefined}
              >
                <div>
                  {name}
                  <small>{category}</small>
                </div>
                <div
                  role='radiogroup'
                  aria-label={`Kehadiran ${name}`}
                  className='demo-status'
                >
                  {(['Hadir', 'Izin'] as const).map((status) => (
                    <label key={status}>
                      <input
                        className='sr-only'
                        type='radio'
                        name={`demo-${name}`}
                        value={status}
                        checked={statuses[index] === status}
                        onChange={() => record(index, status)}
                      />
                      {status === 'Hadir' ? (
                        <Check size={16} aria-hidden='true' />
                      ) : (
                        <Clock3 size={16} aria-hidden='true' />
                      )}
                      {status}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div className='demo-summary' role='status' aria-atomic='true'>
              <span>{roster.length} peserta</span>
              <strong>
                {present} hadir, {excused} izin
              </strong>
            </div>
            <Button
              variant='ghost'
              className='demo-add'
              aria-disabled={!nextParticipant}
              onClick={() => {
                if (nextParticipant) setStatuses([...statuses, 'Hadir'])
              }}
            >
              {nextParticipant ? (
                <>
                  <UserPlus aria-hidden='true' /> Tambah peserta contoh
                </>
              ) : (
                <>
                  <Check aria-hidden='true' /> Peserta masuk sensus
                </>
              )}
            </Button>
          </div>
        </div>
        <a className='landing-next' href='#lupg'>
          Lanjut ke laporan bulanan <ArrowDown size={18} aria-hidden='true' />
        </a>
      </section>
      <CensusDemo participants={roster.length} />
    </div>
  )
}
