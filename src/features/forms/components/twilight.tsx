import { useState, useId, type ReactNode } from 'react'
import { format } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { MapPin, CalendarDays } from 'lucide-react'
import { type FormBanner } from '@/lib/schema'
import { LedgeCat } from './ledge-cat'
import { PhotoCredit } from './photo-credit'

// Original vector illustration. Keep all detail below the title or to its right.
function Skyline() {
  const uid = useId()
  const glow = uid + '-glow'
  const crescent = uid + '-crescent'
  return (
    <svg
      className='roll-skyline'
      aria-hidden='true'
      focusable='false'
      viewBox='0 0 560 195'
    >
      <defs>
        <radialGradient id={glow}>
          <stop stopColor='#ffdb98' stopOpacity='.9' />
          <stop offset='.5' stopColor='#f7ba81' stopOpacity='.45' />
          <stop offset='1' stopColor='#ffb578' stopOpacity='0' />
        </radialGradient>
        <mask id={crescent}>
          <circle cx='397' cy='41' r='15' fill='white' />
          <circle cx='403' cy='35' r='14' fill='black' />
        </mask>
      </defs>
      <ellipse
        cx='432'
        cy='163'
        rx='254'
        ry='121'
        fill={'url(#' + glow + ')'}
      />
      <circle
        cx='397'
        cy='41'
        r='38'
        opacity='.18'
        fill={'url(#' + glow + ')'}
      />
      <circle
        cx='397'
        cy='41'
        r='16'
        fill='#ffe4ab'
        mask={'url(#' + crescent + ')'}
      />
      <g fill='#f9e3aa'>
        {[
          [366, 33],
          [427, 24],
          [460, 50],
          [528, 31],
          [551, 76],
          [363, 75],
          [303, 148],
          [381, 109],
          [247, 145],
          [127, 147],
          [206, 161],
          [483, 17],
          [490, 82],
          [41, 144],
          [374, 98],
          [532, 105],
          [288, 7],
          [193, 11],
          [371, 9],
        ].map(([x, y], i) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r={i % 3 === 0 ? 1.3 : 0.85}
            opacity={i % 2 ? 0.65 : 0.95}
          />
        ))}
        {[
          [357, 55],
          [465, 26],
          [534, 53],
          [414, 84],
          [365, 114],
          [184, 142],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={'translate(' + x + ' ' + y + ')'}
            d='M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z'
          />
        ))}
      </g>
      <g fill='#ffe4be' opacity='.34'>
        <path d='M355 101q18-3 22-1 10-7 20-1l17 2ZM463 91q9-2 15-1 12-7 19-1l17 2ZM512 117q19-3 25-2 9-7 19-1l14 3Z' />
      </g>
      <path
        fill='#427b80'
        d='M0 154Q27 144 64 155T158 164Q184 152 202 155T254 150Q291 132 314 142T353 143Q388 116 415 131T510 129Q544 113 564 130V195H0Z'
      />
      <path
        fill='#28616a'
        d='M0 148Q43 153 70 165T219 166Q281 166 330 150T409 149Q443 166 503 140L560 132V195H0Z'
      />
      <g fill='#1b505b'>
        <path d='M253 168v-11h15v5h13v-7h8v-6l9-4 10 4v8h11v-7h19v14h25v19H253Z' />
        <path d='M318 155v-21l4-6 4 6v21zm17 14v-20h2c-1-8 6-10 12-16 6 6 13 8 12 16h2v20z' />
        <path d='M507 157v-18h11v-5h4c-1-9 9-11 15-19 6 8 16 10 15 19h8v23Z' />
      </g>
      <g fill='#ffdb92'>
        {[267, 285, 297, 303, 328, 343, 348, 353, 530, 536, 542].map((x, i) => (
          <rect
            key={x}
            x={x}
            y={x > 500 ? 139 : i < 5 ? 157 : 152}
            width='2'
            height='4'
            opacity={i % 2 ? 1 : 0.65}
          />
        ))}
      </g>
      <g fill='#103d49'>
        {[
          [379, 99, 0.67],
          [501, 68, 1],
        ].map(([x, y, k]) => (
          <g
            key={x}
            transform={'translate(' + x + ' ' + y + ') scale(' + k + ')'}
          >
            <path d='M-7 112 -5 29H5L7 112ZM-9 26H9L5 32H-5ZM-7 14 0 0 7 14ZM-5 14h10v13h-10z' />
            <path
              d='M-5 15H5M-8 26H8M-6 47H6M0 4V-5'
              stroke='#edb872'
              strokeWidth='1.5'
            />
            <path
              d='M-2 24v-5q2-5 4 0v5ZM-1.5 59V54q1.5-4 3 0v5Z'
              fill='#ffdf91'
            />
            <path d='M-8 48H8L5 52H-5Z' />
          </g>
        ))}
        <path d='M394 173V135H400C390 112 421 107 436 86C451 107 482 112 472 135H478V175Z' />
        <path
          d='M400 134C390 112 421 107 436 86 415 110 411 121 415 134ZM436 86C458 110 463 124 459 134H471C481 112 451 107 436 86Z'
          fill='#19525a'
        />
        <path
          fill='none'
          stroke='#efbf76'
          strokeWidth='1.5'
          d='M395 135H477M436 86V74M399 139H473'
        />
        <circle cx='436' cy='84' r='3' fill='#ffc77e' />
        <path fill='#ffe5a3' d='M437 68a4 4 0 1 0 4 4 4 4 0 0 1-4-4Z' />
        <path d='M367 174v-25h4q13-16 26 0h9v25zm102 0v-26h6q14-16 27 0h6v26z' />
      </g>
      <g fill='#ffcd78'>
        {[377, 386, 405, 414, 449, 458, 481, 490].map((x) => (
          <path
            key={x}
            transform={
              'translate(' + x + ' ' + (x > 400 && x < 470 ? 146 : 154) + ')'
            }
            d='M0 9V2Q2-2 4 2V9Z'
          />
        ))}
        <path
          d='M425 172V154Q425 147 436 142Q447 147 447 154V172Z'
          fill='#e8a55f'
        />
        <path
          d='M429 172V155Q429 149 436 146Q443 149 443 155V172Z'
          fill='#ffe29a'
        />
      </g>
      <g fill='#0a313b'>
        <path d='M0 140Q20 133 41 164Q74 157 103 176C178 181 268 157 319 170Q349 158 372 165Q407 172 442 166T560 148V195H0Z' />
        {[
          [4, 121, 1.15],
          [19, 143, 0.93],
          [33, 150, 0.85],
          [61, 159, 0.62],
          [76, 163, 0.56],
          [305, 154, 0.6],
          [357, 145, 0.83],
          [370, 153, 0.45],
          [466, 152, 0.55],
          [518, 139, 0.76],
          [537, 122, 1.05],
          [554, 104, 1.35],
        ].map(([x, y, k]) => (
          <path
            key={x}
            transform={'translate(' + x + ' ' + y + ') scale(' + k + ')'}
            d='M0 0Q-5 1-4 11Q-10 17-8 24Q-14 37-3 39V48H3V39Q13 37 8 24Q9 15 5 12Q5 3 0 0Z'
          />
        ))}
      </g>
      <path
        d='M0 185H560M0 189H560'
        stroke='#527983'
        strokeWidth='1'
        opacity='.56'
      />
    </svg>
  )
}

export function AttendanceBanner({
  title,
  place,
  banner,
}: {
  place?: string
  title: string
  banner?: FormBanner | null
}) {
  return (
    <Twilight banner={banner}>
      <div className='roll-date'>
        <CalendarDays size={15} aria-hidden />
        {format(new Date(), 'dd MMM yyyy', { locale: idLocale })}
      </div>
      <h1>{title}</h1>
      {place && (
        <p className='roll-place'>
          <MapPin size={15} aria-hidden />
          {place}
        </p>
      )}
    </Twilight>
  )
}

export function Twilight({
  children,
  success = false,
  loading = false,
  banner,
}: {
  children: ReactNode
  success?: boolean
  loading?: boolean
  banner?: FormBanner | null
}) {
  return (
    <BannerFrame
      key={banner?.url}
      banner={banner}
      success={success}
      loading={loading}
    >
      {children}
    </BannerFrame>
  )
}

function BannerFrame({
  children,
  success,
  loading,
  banner,
}: Parameters<typeof Twilight>[0]) {
  const [image, setImage] = useState<'pending' | 'ready' | 'failed'>('pending')
  const visible = !!banner && image === 'ready'
  const photo = !!banner && image !== 'failed'
  return (
    <header
      className='roll-header'
      data-loading={loading}
      data-success={success}
      data-photo={visible}
      data-custom={photo}
    >
      {!loading && !photo && <Skyline />}
      {photo && (
        <img
          className='roll-photo'
          alt=''
          src={banner.url}
          fetchPriority='high'
          onLoad={() => setImage('ready')}
          onError={() => setImage('failed')}
        />
      )}
      <div className='roll-heading'>
        {children}
        {photo && (
          <div className='roll-credit'>
            {visible && <PhotoCredit banner={banner} />}
          </div>
        )}
      </div>
      <LedgeCat resting={!!loading} />
      {!loading && <LedgeCat resting={false} gray />}
    </header>
  )
}
