import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { GripVertical } from 'lucide-react'

type Point = { x: number; y: number }
function targetAt({ x, y }: Point, source: string) {
  const code = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>('[data-fgd-group]')?.dataset.fgdGroup
  return code !== source && code?.[0] === source[0] ? code : ''
}

export function MemberGrip({
  name,
  source,
  onDrop,
  onOpen,
}: {
  name: string
  source: string
  onDrop: (code: string) => void
  onOpen: () => void
}) {
  // Keep pointer updates local so dragging doesn't re-render the whole roster.
  const [position, set] = useState<Point>()
  const [target, highlight] = useState('')
  const point = useRef<Point | undefined>(undefined)
  const active = !!position
  useEffect(() => {
    if (!active) return
    let previous: HTMLElement | null = null
    let frame: number
    function track() {
      const p = point.current
      if (!p) return
      const speed = p.y < 72 ? -12 : p.y > window.innerHeight - 72 ? 12 : 0
      if (speed) window.scrollBy(0, speed)
      const code = targetAt(p, source)
      const next = code
        ? document.querySelector<HTMLElement>('[data-fgd-group="' + code + '"]')
        : null
      if (previous !== next) {
        previous?.removeAttribute('data-drop')
        next?.setAttribute('data-drop', 'true')
        highlight(code)
        previous = next
      }
      frame = requestAnimationFrame(track)
    }
    frame = requestAnimationFrame(track)
    return () => {
      cancelAnimationFrame(frame)
      previous?.removeAttribute('data-drop')
    }
  }, [active, source])
  const update = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    point.current = { x: e.clientX, y: e.clientY }
    set(point.current)
  }
  const reset = () => {
    point.current = undefined
    set(undefined)
    highlight('')
  }
  return (
    <>
      <button
        type='button'
        aria-label={'Drag ' + name}
        className='-ms-3 flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground hover:bg-muted active:cursor-grabbing'
        onClick={(e) => {
          if (e.detail === 0) onOpen()
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          update(e)
        }}
        onPointerMove={update}
        onLostPointerCapture={reset}
        onPointerCancel={reset}
        onPointerUp={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const code = targetAt({ x: e.clientX, y: e.clientY }, source)
          reset()
          if (code) onDrop(code)
        }}
      >
        <GripVertical className='size-4' />
      </button>
      {position && (
        <span
          className='pointer-events-none fixed z-50 max-w-56 truncate rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground shadow-md'
          style={{
            top: Math.max(0, position.y - 48),
            left: Math.min(position.x, window.innerWidth - 232),
          }}
        >
          {name} {target && '→ ' + target}
        </span>
      )}
    </>
  )
}
