import { useEffect, useState } from 'react'
import { Maximize, Minimize, TimerIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { ClockData, Panel } from './model'
import { remainingSeconds } from './tools'

export function Countdown({ data, panel }: { data: ClockData; panel?: Panel }) {
  const { timer, serverTime } = data
  const [full, setFull] = useState(false)
  const [minutes, setMinutes] = useState(15)
  const [sample, tick] = useState({ serverTime, elapsed: 0 })
  useEffect(() => {
    if (!timer?.endsAt) return
    const start = performance.now()
    const id = window.setInterval(
      () => tick({ serverTime, elapsed: performance.now() - start }),
      250
    )
    return () => clearInterval(id)
  }, [timer?.endsAt, serverTime])
  const now =
    serverTime + (sample.serverTime === serverTime ? sample.elapsed : 0)
  const left = timer ? remainingSeconds(timer, now) : 0
  const send = (command: string) =>
    panel?.run('board', {
      mode: 'fgd',
      op: 'timer',
      command,
      seconds: minutes * 60,
    })

  if (!timer && !panel && !full) return null
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440
  const seconds = timer ? left : panel && valid ? minutes * 60 : 0
  const time = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  const status = !timer
    ? panel
      ? 'Ready'
      : 'Waiting for the timer'
    : !left
      ? 'Time is up'
      : timer.remaining
        ? 'Paused'
        : 'Running'
  const controls = panel && !panel.readonly && (
    <div className='flex flex-wrap items-center justify-center gap-2 [&_button]:h-11 sm:[&_button]:h-9 [&_input]:h-11 sm:[&_input]:h-9'>
      {!left ? (
        <>
          <label className='flex items-center gap-2 text-sm'>
            <Input
              type='number'
              min={1}
              max={1440}
              className='w-20'
              value={minutes || ''}
              onChange={(x) => setMinutes(Number(x.target.value))}
            />{' '}
            minutes
          </label>
          <Button disabled={!valid} onClick={() => send('start')}>
            Start timer
          </Button>
        </>
      ) : (
        <Button onClick={() => send(timer?.remaining ? 'resume' : 'pause')}>
          {timer?.remaining ? 'Resume' : 'Pause'}
        </Button>
      )}
      {timer && (
        <Button variant='outline' onClick={() => send('reset')}>
          Reset
        </Button>
      )}
    </div>
  )
  return (
    <div className='flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3'>
      <TimerIcon className='size-5' />
      <strong className='text-sm'>FGD timer</strong>
      {timer && (
        <>
          <span
            role='timer'
            className={
              'font-semibold tabular-nums ' + (panel ? 'text-2xl' : 'text-5xl')
            }
          >
            {time}
          </span>
          <span role='status' className='text-sm'>
            {status}
          </span>
        </>
      )}
      <div className='ms-auto flex flex-wrap items-center justify-end gap-2'>
        {!full && controls}
        <Dialog open={full} onOpenChange={setFull}>
          <DialogTrigger asChild>
            <Button
              variant='outline'
              className='h-11 sm:h-9'
              aria-label='Show FGD timer full screen'
            >
              <Maximize />
              Full screen
            </Button>
          </DialogTrigger>
          <DialogContent
            showCloseButton={false}
            onOpenAutoFocus={(e) => {
              // The viewport-sized dialog also works without the Fullscreen API.
              const stage = e.currentTarget
              if (stage instanceof HTMLElement && !document.fullscreenElement) {
                stage.addEventListener('fullscreenchange', () => {
                  if (!document.fullscreenElement) setFull(false)
                })
                void stage.requestFullscreen?.().catch(() => undefined)
              }
            }}
            className='top-0 left-0 h-dvh max-w-full translate-x-0 translate-y-0 grid-cols-1 grid-rows-[auto_1fr_auto] overflow-y-auto rounded-none border-0 p-4 motion-reduce:animate-none sm:max-w-full sm:p-6'
          >
            <header className='flex items-center justify-between gap-3'>
              <DialogTitle className='flex min-w-0 items-center gap-2 text-lg'>
                <TimerIcon className='size-5 shrink-0' /> FGD timer
              </DialogTitle>
              <DialogClose asChild>
                <Button
                  variant='outline'
                  className='size-11'
                  aria-label='Exit timer full screen'
                >
                  <Minimize />
                </Button>
              </DialogClose>
            </header>
            <div className='grid grid-cols-1 content-center justify-items-center gap-4 text-center'>
              {panel && (
                <p className='max-w-full truncate text-xl font-medium text-muted-foreground sm:text-3xl'>
                  {panel.event.config.title}
                </p>
              )}
              <span
                role='timer'
                className={
                  'leading-none font-semibold tracking-tight tabular-nums ' +
                  (timer && left <= 60 ? 'text-destructive' : '')
                }
                style={{
                  fontSize:
                    time.length > 5 ? 'min(20vw,40dvh)' : 'min(29vw,40dvh)',
                }}
              >
                {time}
              </span>
              <DialogDescription
                role='status'
                className='text-2xl font-medium text-foreground md:text-4xl'
              >
                {status}
              </DialogDescription>
            </div>
            <footer className='pb-2'>{controls}</footer>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
