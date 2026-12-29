import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { effect } from './audio'
import { type Visual, type Wheel as Result, visualDefaults } from './model'
import './wheel.css'

const colors = [
  '#164E63',
  '#115E59',
  '#1E40AF',
  '#3730A3',
  '#6B21A8',
  '#9D174D',
  '#92400E',
  '#9F1239',
]
function Face({ names }: { names: string[] }) {
  const arc = 360 / names.length
  const x = Math.sin((arc * Math.PI) / 360) * 190,
    y = -Math.cos((arc * Math.PI) / 360) * 190
  return (
    <svg viewBox='-200 -200 400 400' className='size-full' aria-hidden='true'>
      <circle r='198' fill='#0f172a' />
      <circle r='192' fill='white' />
      {names.map((name, i) => (
        <g key={i} transform={'rotate(' + i * arc + ')'}>
          <path
            fill={colors[i % colors.length]}
            stroke='white'
            strokeWidth='1'
            d={['M 0 0 L', -x, y, 'A 190 190 0 0 1', x, y, 'Z'].join(' ')}
          />
          <text
            transform='rotate(-90)'
            x='151'
            y='4'
            fontSize={names.length > 16 ? 10 : 12}
            fontWeight={600}
            fill='white'
            textAnchor='end'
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
export default function Wheel({
  wheel,
  visual = visualDefaults,
  project = false,
  preview = [],
  replay = false,
  onFinish,
}: {
  wheel: Result | null
  visual?: Visual
  project?: boolean
  preview?: string[]
  replay?: boolean
  onFinish?: () => void
}) {
  return (
    <Spin
      key={wheel?.at ?? 'idle'}
      wheel={wheel}
      visual={visual}
      project={project}
      preview={preview}
      replay={replay}
      onFinish={onFinish}
    />
  )
}
function Spin({
  wheel,
  visual,
  project,
  preview,
  replay,
  onFinish,
}: {
  wheel: Result | null
  visual: Visual
  project: boolean
  preview: string[]
  replay: boolean
  onFinish?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const result = wheel?.results?.find((r) => r.latest)
  const names = wheel?.labels?.slice() ?? preview.slice(0, 24)
  if (result) {
    const i = names.indexOf(result.label)
    if (i > 0) names[i] = names[0]
    names[0] = result.label
  }
  const [timing] = useState(() => {
    const ms = Math.min(30, Math.max(2, visual.seconds ?? 8)) * 1000
    const offset =
      wheel && !replay
        ? Math.max(0, Date.parse(wheel.now) - Date.parse(wheel.at))
        : 0
    const spin =
      result &&
      names.length > 1 &&
      offset < ms &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    return { ms, offset, spin }
  })
  const [done, setDone] = useState(!timing.spin)
  const finish = useRef(onFinish)
  useEffect(() => {
    const node = ref.current
    if (!timing.spin || !node) {
      finish.current?.()
      return
    }
    const anim = node.animate(
      [{ transform: 'rotate(-3190deg)' }, { transform: 'rotate(0deg)' }],
      { duration: timing.ms, easing: 'cubic-bezier(.12,.56,.16,1)' }
    )
    anim.currentTime = timing.offset
    const ticks = visual.sound
      ? window.setInterval(() => effect(0.04, 550), 150)
      : undefined
    anim.onfinish = () => {
      clearInterval(ticks)
      setDone(true)
      finish.current?.()
      if (visual.fanfare) effect(0.6, 1800)
      if (visual.confetti)
        for (let i = 0; i < 50; i++) {
          const el = document.createElement('i')
          el.className =
            'pointer-events-none absolute start-1/2 top-1/2 h-3 w-2'
          el.style.backgroundColor = colors[i % 8]
          node.parentElement?.appendChild(el)
          const dx = (Math.random() - 0.5) * 100
          el.animate(
            [
              { transform: 'translate(0,0)' },
              { transform: 'translate(' + dx + 'vw,-34vh) rotate(250deg)' },
              {
                transform: 'translate(' + dx + 'vw,40vh) rotate(720deg)',
                opacity: 0,
              },
            ],
            { duration: 1200 + Math.random() * 900 }
          ).onfinish = () => el.remove()
        }
    }
    return () => {
      anim.cancel()
      clearInterval(ticks)
    }
  }, [timing, visual.sound, visual.fanfare, visual.confetti])

  const results = done ? (wheel?.results ?? []) : []
  return (
    <section
      className={cn(
        'draw-stage',
        project && 'is-projecting',
        results.length > 0 && 'has-results'
      )}
    >
      {visual.prize && wheel && <h2 className='draw-title'>{wheel.title}</h2>}
      <div className='draw-body'>
        <div className='draw-face'>
          <div className='draw-disc'>
            <div ref={ref} className='size-full'>
              <Face
                names={
                  names.length > 1
                    ? names
                    : Array.from({ length: 12 }, () => names[0] ?? '✦')
                }
              />
            </div>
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
          </div>
        </div>
        {results.length > 0 && <Results rows={results} project={project} />}
      </div>
      {!done && (
        <span role='status' className='text-center text-sm'>
          Drawing…
        </span>
      )}
    </section>
  )
}
function Results({
  rows,
  project,
}: {
  rows: NonNullable<Result['results']>
  project: boolean
}) {
  const [page, select] = useState(0)
  const [limit, resize] = useState(() =>
    window.innerWidth < 760 || window.innerHeight < 640 ? 2 : 4
  )
  const count = project ? Math.ceil(rows.length / limit) : 1
  useEffect(() => {
    const change = () =>
      resize(window.innerWidth < 760 || window.innerHeight < 640 ? 2 : 4)
    window.addEventListener('resize', change)
    return () => window.removeEventListener('resize', change)
  }, [])
  useEffect(() => {
    if (count < 2) return
    const id = setInterval(() => select((i) => (i + 1) % count), 8000)
    return () => clearInterval(id)
  }, [count])
  const start = project ? (page % count) * limit : 0
  const list = project ? rows.slice(start, start + limit) : rows
  return (
    <div className='draw-results'>
      <div className='flex items-center justify-between gap-2 border-b pb-2 text-sm font-medium text-muted-foreground'>
        <span>
          {rows.every((w) => w.status === 'confirmed')
            ? 'Winners'
            : 'Draw results'}{' '}
          · {rows.length}
        </span>
        {count > 1 && (
          <button
            className='rounded-md border px-3 py-1'
            onClick={() => select((page + 1) % count)}
          >
            Next · {(page % count) + 1}/{count}
          </button>
        )}
      </div>
      <ol aria-live='polite' className='divide-y'>
        {list.map((w, i) => (
          <li
            key={start + i}
            className='flex min-w-0 items-baseline gap-3 py-3'
          >
            <span className='shrink-0 font-medium text-muted-foreground tabular-nums'>
              {String(start + i + 1).padStart(2, '0')}
            </span>
            <div className='min-w-0'>
              <div className='draw-name'>
                {w.label !== w.name ? w.label + ' · ' : ''}
                {w.name}
              </div>
              <div className='mt-1 text-muted-foreground'>
                {[
                  w.status === 'confirmed' ? 'Confirmed' : 'Selected',
                  w.origin,
                  w.category,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
