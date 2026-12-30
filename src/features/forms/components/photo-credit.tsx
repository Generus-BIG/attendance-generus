import type { FormBanner } from '@/lib/schema'

const referral = '?utm_source=generus_dashboard&utm_medium=referral'

export function PhotoCredit({ banner }: { banner: FormBanner }) {
  return (
    <span className='wrap-anywhere'>
      Photo by{' '}
      <a
        className='underline underline-offset-2 hover:no-underline'
        href={'https://unsplash.com/@' + banner.username + referral}
        target='_blank'
        rel='noopener noreferrer'
      >
        {banner.name}
      </a>
      {' on '}
      <a
        className='underline underline-offset-2 hover:no-underline'
        href={'https://unsplash.com/' + referral}
        target='_blank'
        rel='noopener noreferrer'
      >
        Unsplash
      </a>
    </span>
  )
}
