import { wheelColors as colors } from './tools'

export function Face({
  names,
  groups = false,
}: {
  names: string[]
  groups?: boolean
}) {
  const arc = 360 / names.length
  const x = Math.sin((arc * Math.PI) / 360) * 190,
    y = -Math.cos((arc * Math.PI) / 360) * 190
  return (
    <svg viewBox='-200 -200 400 400' className='size-full' aria-hidden='true'>
      <circle r='198' fill='#0f172a' />
      <circle r='192' fill='white' />
      {names.map((name, i) => (
        <g key={i} transform={'rotate(' + i * arc + ')'}>
          {names.length === 1 ? (
            <circle r='190' fill={colors[0]} />
          ) : (
            <path
              fill={colors[i % colors.length]}
              stroke='white'
              strokeWidth='1'
              d={['M 0 0 L', -x, y, 'A 190 190 0 0 1', x, y, 'Z'].join(' ')}
            />
          )}
          <text
            transform='rotate(-90)'
            x={groups ? 135 : 151}
            dy={groups ? '.35em' : 4}
            fontSize={
              groups
                ? Math.min(30, 640 / names.length)
                : names.length > 16
                  ? 10
                  : 12
            }
            fontWeight={600}
            fill='white'
            textAnchor={groups ? 'middle' : 'end'}
          >
            {name.length > 15 ? name.slice(0, 14) + '…' : name}
          </text>
        </g>
      ))}
      <circle r='34' fill='#fff' />
      <circle r='29' fill='#0f172a' />
      <path
        d='M 0 -15 L 4 -4 L 15 0 L 4 4 L 0 15 L -4 4 L -15 0 L -4 -4 Z'
        fill='white'
      />
    </svg>
  )
}
export function Pointer() {
  return (
    <svg
      viewBox='0 0 32 40'
      className='absolute -top-1 left-1/2 w-[7%] -translate-x-1/2'
      aria-hidden='true'
    >
      <path
        d='M2 2 H30 L16 37 Z'
        fill='#facc15'
        stroke='#0f172a'
        strokeWidth='2'
      />
    </svg>
  )
}
