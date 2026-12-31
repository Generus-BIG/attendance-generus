import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { effect } from './audio'
import { type Visual, type Wheel as Result, visualDefaults } from './model'
import { wheelColors } from './tools'
import { Face, Pointer } from './wheel-face'
import './wheel.css'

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
  const names = wheel?.labels ?? preview
  const winner = result ? names.indexOf(result.label) : -1
  // Older servers may still send a sample without the winner.
  const segments = result && winner < 0 ? [result.label, ...names] : names
  const rotation = winner > 0 ? (-360 * winner) / names.length : 0
  const [timing] = useState(() => {
    const ms = Math.min(30, Math.max(2, visual.seconds ?? 8)) * 1000
    const offset =
      wheel && !replay
        ? Math.max(0, Date.parse(wheel.now) - Date.parse(wheel.at))
        : 0
    const spin =
      result &&
      segments.length > 1 &&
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
      [
        { transform: 'rotate(' + (-3240 - rotation) + 'deg)' },
        { transform: 'rotate(0deg)' },
      ],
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
          el.style.backgroundColor = wheelColors[i % wheelColors.length]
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
  }, [rotation, timing, visual.sound, visual.fanfare, visual.confetti])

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
              <div
                className='size-full'
                style={{ transform: 'rotate(' + rotation + 'deg)' }}
              >
                <Face names={segments} />
              </div>
            </div>
            <span
              className='pointer-events-none absolute inset-0 grid place-items-center text-[4cqi] font-bold text-white tabular-nums'
              aria-label={segments.length + ' participants'}
            >
              {segments.length}
            </span>
            <Pointer />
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
