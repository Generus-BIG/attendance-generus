import { useEffect, useState } from 'react'
import { TimerIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ClockData, Panel } from './model'
import { remainingSeconds } from './tools'

export function Countdown({ data, panel }: { data: ClockData; panel?: Panel }) {
  const { timer, serverTime } = data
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
  if (!timer && !panel) return null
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
            {[Math.floor(left / 60), left % 60]
              .map((n) => String(n).padStart(2, '0'))
              .join(':')}
          </span>
          <span role='status' className='text-sm'>
            {!left ? 'Time is up' : timer.remaining ? 'Paused' : 'Running'}
          </span>
        </>
      )}
      {panel && !panel.readonly && (
        <div className='ms-auto flex flex-wrap items-center gap-2'>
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
              <Button
                disabled={
                  !Number.isInteger(minutes) || minutes < 1 || minutes > 1440
                }
                onClick={() => send('start')}
              >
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
      )}
    </div>
  )
}
