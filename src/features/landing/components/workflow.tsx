function Register() {
  return (
    <svg viewBox='0 0 88 80' aria-hidden='true'>
      <g transform='rotate(-9 41 40)'>
        <rect x='15' y='10' width='49' height='61' rx='6' fill='#158b7b' />
        <rect x='20' y='14' width='39' height='52' rx='3' fill='#fffcf0' />
        <path
          d='M29 16v-5c0-2 1-3 3-3h3a5 5 0 0 1 10 0h3c2 0 3 1 3 3v5z'
          fill='#ffc054'
        />
        <path
          d='M27 28l3 3 5-6m-8 15 3 3 5-6m-8 15 3 3 5-6'
          stroke='#007765'
          strokeWidth='3'
        />
        <path d='M40 29h12M40 41h12M40 53h8' />
      </g>
      <g transform='rotate(29 66 43)'>
        <path d='M61 22q0-3 3-3h4q3 0 3 3v37l-5 10-5-10z' fill='#ffbb4e' />
        <path d='M61 27h10v5H61zM61 59h10l-5 10z' fill='#fff9df' />
        <path d='M64 65h4l-2 4z' fill='currentColor' />
      </g>
    </svg>
  )
}

function Report() {
  return (
    <svg viewBox='0 0 88 80' aria-hidden='true'>
      <g transform='rotate(7 45 40)'>
        <rect x='21' y='12' width='48' height='58' rx='4' fill='#5bbdae' />
      </g>
      <g transform='rotate(-6 42 38)'>
        <path
          d='M22 7h29l13 13v42q0 4-4 4H22q-4 0-4-4V11q0-4 4-4Z'
          fill='#fffcf0'
        />
        <path d='M51 7v10q0 3 3 3h10Z' fill='#ffc054' />
        <path d='M26 18h15m-15 7h18M26 57h30' />
        <path d='M27 50V40h6v10zm11 0V34h6v16zm11 0V29h6v21z' fill='#44ae9d' />
      </g>
      <circle cx='65' cy='56' r='13' fill='#ffbc49' />
      <path d='m59 56 4 4 8-9' strokeWidth='3' />
    </svg>
  )
}

function Screen() {
  return (
    <svg viewBox='0 0 88 80' aria-hidden='true'>
      <path d='M44 6v64M42 55 25 73m21-18 17 18' strokeWidth='3.5' />
      <path d='M13 16h62v40H13z' fill='#fffcf0' />
      <rect x='8' y='10' width='72' height='8' rx='3' fill='#43ad9b' />
      <rect x='10' y='54' width='68' height='5' rx='2' fill='#43ad9b' />
      <path d='M32 25a11 11 0 1 0 11 11H32Z' fill='#ffbc49' />
      <path d='M36 23v9h9q-1-8-9-9Z' fill='#5bbdae' />
      <path d='M52 29h14M52 36h14M52 43h9' />
    </svg>
  )
}

const steps = [
  {
    href: '#absensi',
    title: 'Catat kehadiran',
    workspace: 'Absensi Generus',
    Illustration: Register,
  },
  {
    href: '#lupg',
    title: 'Lengkapi laporan',
    workspace: 'LUPG kelompok',
    Illustration: Report,
  },
  {
    href: '#rekap',
    title: 'Tinjau capaian',
    workspace: 'Rekap desa',
    Illustration: Screen,
  },
]

export function Workflow() {
  return (
    <nav
      id='alur-kerja'
      tabIndex={-1}
      className='landing-container landing-workflow'
      aria-label='Alur kerja'
    >
      <ol>
        {steps.map(({ href, title, workspace, Illustration }) => (
          <li key={href}>
            <a href={href}>
              <Illustration />
              <span>
                {title}
                <small>{workspace}</small>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
