import './public-attendance.css'
import { Twilight } from './twilight'

export function LoadingForm({
  registration = false,
}: {
  registration?: boolean
}) {
  return (
    <article className='roll-sheet' role='status' aria-atomic='true'>
      <Twilight loading>
        <p className='roll-loading-status'>Memuat formulir...</p>
        <p className='roll-loading-title'>
          {registration ? 'Pendaftaran Peserta Baru' : 'Absensi'}
        </p>
        <div className='roll-progress' aria-hidden='true' />
      </Twilight>
      <div className='roll-skeleton' aria-hidden='true'>
        <div className='space-y-3'>
          <i className='w-2/3' />
          <i />
          <i className='w-4/5' />
        </div>
        <div className='roll-placeholder'>
          <i />
        </div>
        <div className='grid grid-cols-2 gap-4'>
          <div className='roll-placeholder'>
            <i className={registration ? '' : 'w-20'} />
          </div>
          <div className='roll-placeholder'>
            <i className={registration ? '' : 'w-20'} />
          </div>
        </div>
        {registration ? (
          <div className='roll-placeholder'>
            <i />
          </div>
        ) : (
          <div className='roll-placeholder roll-choices'>
            <div className='flex flex-wrap gap-4'>
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
