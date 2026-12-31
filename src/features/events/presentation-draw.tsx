import { useRef, useState } from 'react'
import { Disc3, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Fullscreen } from './board'
import { Pick } from './controls'
import type { Panel } from './model'
import { presentationGroups } from './tools'
import { Face, Pointer } from './wheel-face'

function loadOrder(key: string): string[] {
  try {
    const order: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    if (
      Array.isArray(order) &&
      order.every((code) => typeof code === 'string' && /^[AG]\d+$/.test(code))
    )
      return order
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return []
}

type Spin = { codes: string[]; index: number }

export function PresentationDraw({ event, readonly }: Panel) {
  const key = 'fgd-order:' + event.id
  const [order, setOrder] = useState(() => loadOrder(key))
  const [scope, setScope] = useState('')
  const [reset, confirmReset] = useState(false)
  const [saved, setSaved] = useState(true)
  const [spin, setSpin] = useState<Spin>()
  const [busy, setBusy] = useState(false)
  const alreadyFullscreen = useRef(false)
  const activeSpin = useRef<Animation | null>(null)
  const disc = useRef<HTMLDivElement>(null)
  const { live, draft } = event.boards.fgd
  const groups = live ?? draft
  const remaining = presentationGroups(event, scope, order)
  const codes = spin?.codes ?? remaining
  const shown = busy ? order.slice(0, -1) : order
  const latest = spin && !busy ? spin.codes[spin.index] : undefined
  const unavailable =
    event.status !== 'open'
      ? 'Start the event to draw.'
      : readonly
        ? 'Waiting for a connection to the event.'
        : !groups
          ? 'Create FGD groups and assign members to draw.'
          : !remaining.length
            ? presentationGroups(event, scope, []).length
              ? 'All eligible groups in this pool have been drawn.'
              : 'No groups with checked-in members in this pool.'
            : ''

  function save(next: string[]) {
    setOrder(next)
    try {
      sessionStorage.setItem(key, JSON.stringify(next))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }

  function draw() {
    if (busy || unavailable || reset || !disc.current) return
    const index = Math.floor(Math.random() * remaining.length)
    setSpin({ codes: remaining, index })
    // Commit the pick before animating so a refresh cannot repeat a draw.
    save([...order, remaining[index]])
    if (
      remaining.length === 1 ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    setBusy(true)
    const animation = disc.current.animate(
      [
        { transform: 'rotate(0deg)' },
        {
          transform:
            'rotate(' + (1800 - (index * 360) / remaining.length) + 'deg)',
        },
      ],
      { duration: 4200, easing: 'cubic-bezier(.14,.59,.16,1)' }
    )
    activeSpin.current = animation
    animation.onfinish = animation.oncancel = () => {
      if (activeSpin.current === animation) {
        activeSpin.current = null
        setBusy(false)
      }
    }
  }

  const prompt = !remaining.length
    ? 'No groups available'
    : shown.length
      ? 'Who presents next?'
      : 'Who presents first?'

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) {
          alreadyFullscreen.current = !!document.fullscreenElement
        } else {
          if (!alreadyFullscreen.current && document.fullscreenElement)
            void document.exitFullscreen().catch(() => {})
          activeSpin.current?.cancel()
          activeSpin.current = null
          confirmReset(false)
          setBusy(false)
          setSpin(undefined)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={groups ? 'default' : 'outline'}
          className='h-11 sm:h-9'
        >
          <Disc3 /> Presentation wheel
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className='h-dvh max-w-full grid-cols-1 grid-rows-[auto_1fr] overflow-y-auto rounded-none border-0 p-4 motion-reduce:animate-none sm:max-w-full sm:p-6'
      >
        <header className='flex items-center gap-2 border-b pb-4'>
          <div className='me-auto min-w-0'>
            <DialogTitle className='text-lg'>FGD presentations</DialogTitle>
            <DialogDescription className='truncate'>
              {event.config.title}
            </DialogDescription>
          </div>
          <Fullscreen />
          <DialogClose asChild>
            <Button
              size='icon'
              variant='outline'
              aria-label='Close presentation wheel'
            >
              <X />
            </Button>
          </DialogClose>
        </header>
        <div className='mx-auto grid w-full max-w-6xl grid-cols-1 content-center items-center gap-5 md:grid-cols-[1.25fr_1fr] md:gap-10'>
          <div className='relative mx-auto aspect-square w-[min(100%,34dvh)] md:w-[min(100%,74dvh)]'>
            <div
              ref={disc}
              className='size-full'
              style={{
                transform: spin
                  ? 'rotate(' + (-spin.index * 360) / codes.length + 'deg)'
                  : undefined,
              }}
            >
              {codes.length ? (
                <Face names={codes} groups />
              ) : (
                <div
                  aria-hidden
                  className='grid size-full place-items-center rounded-full border border-dashed bg-muted/40 text-muted-foreground'
                >
                  <Disc3 className='size-1/3' strokeWidth={1} />
                </div>
              )}
            </div>
            {!!codes.length && <Pointer />}
          </div>
          <div className='flex min-w-0 flex-col gap-4 md:gap-6'>
            <div role='status'>
              <p className='text-sm font-medium text-muted-foreground'>
                {busy
                  ? 'Drawing a group…'
                  : latest
                    ? 'Selected group'
                    : 'Group draw'}
              </p>
              <p className='mt-1 text-3xl leading-tight font-semibold tracking-tight md:text-5xl'>
                {busy ? 'Spinning…' : latest ? 'Group ' + latest : prompt}
              </p>
            </div>
            <div className='grid gap-2'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <Pick
                  className='h-11 sm:h-11'
                  aria-label='Presentation pool'
                  disabled={busy || reset}
                  value={scope}
                  onChange={(e) => {
                    setScope(e.target.value)
                    setSpin(undefined)
                  }}
                >
                  <option value=''>Both pools</option>
                  <option value='A'>A · APR and AR</option>
                  <option value='G'>G · GPN A and GPN B</option>
                </Pick>
                <span className='text-sm text-muted-foreground'>
                  {remaining.length} remaining
                </span>
              </div>
              <Button
                className='h-12 text-base'
                onClick={draw}
                disabled={!!unavailable || busy || reset}
              >
                <Disc3 />
                {busy
                  ? 'Spinning…'
                  : remaining.length === 1
                    ? 'Select last group'
                    : 'Spin the wheel'}
              </Button>
              <p className='text-sm text-muted-foreground'>
                {busy
                  ? 'Each group can present once.'
                  : unavailable ||
                    'Spin once per presenting group. No repeats.'}
              </p>
            </div>
            <div className='border-t pt-3'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <h3 className='text-sm font-semibold'>
                  Presentation order · {shown.length}
                </h3>
                {!!shown.length && !reset && (
                  <Button
                    variant='ghost'
                    className='h-11 sm:h-9'
                    disabled={busy}
                    onClick={() => confirmReset(true)}
                  >
                    <RotateCcw /> Reset
                  </Button>
                )}
              </div>
              {reset && (
                <div className='my-2 flex flex-wrap items-center gap-2 text-sm'>
                  Clear the order for both pools?
                  <Button variant='outline' onClick={() => confirmReset(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant='destructive'
                    onClick={() => {
                      save([])
                      setSpin(undefined)
                      confirmReset(false)
                    }}
                  >
                    Clear order
                  </Button>
                </div>
              )}
              <ol className='flex max-h-[16dvh] flex-wrap gap-2 overflow-y-auto'>
                {shown.map((code, i) => (
                  <li
                    key={code}
                    className='mt-2 flex items-center gap-2 rounded-md bg-muted px-3 py-2 font-semibold tabular-nums'
                  >
                    <span className='text-xs font-normal text-muted-foreground'>
                      {i + 1}.
                    </span>
                    {code}
                  </li>
                ))}
              </ol>
              <p className='mt-2 text-sm text-muted-foreground'>
                {saved
                  ? (live
                      ? 'Published groups'
                      : draft
                        ? 'Draft groups'
                        : 'Groups') +
                    ' with checked-in members only. Order saved in this tab.'
                  : 'Tab storage unavailable. Keep this page open to retain the order.'}
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
