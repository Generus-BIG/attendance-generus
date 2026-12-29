import { lazy, Suspense, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BoardView, Fullscreen } from './board'
import { Hint, Sync } from './controls'
import { GroupLookup } from './lookup'
import { MaterialEditor } from './materials'
import { saveMaterial, showScreen } from './service'
import { Countdown } from './timer'

const Wheel = lazy(() => import('./wheel'))
export function EventScreen({ token }: { token: string }) {
  const locked = new URLSearchParams(location.search).has('pin')
  const pin = useRef('')
  const [attempt, unlock] = useState(0)
  const [value, set] = useState('')
  const screen = useQuery({
    // A fresh attempt invalidates the result without caching the PIN in devtools.
    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    queryKey: ['event-screen', token, attempt],
    queryFn: () => showScreen(token, pin.current),
    enabled: !locked || attempt > 0,
    gcTime: 0,
    refetchInterval: (q) =>
      q.state.data === null
        ? false
        : q.state.data?.kind === 'wheel'
          ? 1250
          : 3000,
    retry: false,
  })
  const s = screen.data
  return (
    <main
      className={
        s?.kind === 'wheel'
          ? 'grid h-dvh grid-rows-[auto_minmax(0,1fr)] bg-background p-4'
          : 'min-h-dvh bg-background p-4 sm:p-8'
      }
    >
      {screen.isError && !s ? (
        <Hint>Connection lost. Reconnecting…</Hint>
      ) : locked && (!attempt || s === null) ? (
        <form
          className='mx-auto mt-24 grid max-w-sm gap-4'
          onSubmit={(e) => {
            e.preventDefault()
            pin.current = value
            set('')
            unlock((n) => n + 1)
          }}
        >
          <h1 className='text-2xl font-semibold'>Committee access</h1>
          <Input
            aria-label='Access PIN'
            placeholder='Enter PIN'
            inputMode='numeric'
            type='password'
            required
            value={value}
            onChange={(x) => set(x.target.value)}
          />
          {s === null && <Hint>Check the PIN or link expiration.</Hint>}
          <Button>Open</Button>
        </form>
      ) : s === null ? (
        <Hint>This link is inactive. Ask an event admin for a new link.</Hint>
      ) : !s ? (
        <Hint>Connecting…</Hint>
      ) : (
        <>
          <header className='mb-5 flex flex-wrap items-center gap-3'>
            <h1 className='me-auto text-2xl font-semibold'>
              {s.kind === 'wheel' && !s.visual?.title ? 'Prize draw' : s.title}
            </h1>
            <Sync at={screen.dataUpdatedAt} error={screen.isError} />
            <Fullscreen />
          </header>
          {s.kind === 'lookup' ? (
            <GroupLookup token={token} />
          ) : s.kind === 'materials' ? (
            <div className='mx-auto max-w-3xl space-y-4'>
              <h2 className='font-semibold'>
                Case studies and discussion questions
              </h2>
              {s.codes.map((code) => (
                <MaterialEditor
                  expanded
                  key={code}
                  code={code}
                  value={s.materials[code]}
                  save={async (data) => {
                    try {
                      await saveMaterial({
                        p_token: token,
                        p_pin: pin.current,
                        p_revision: s.revision,
                        p_code: code,
                        p_case: data.caseStudy,
                        p_questions: data.questions,
                      })
                      await screen.refetch()
                      toast.success('Material ' + code + ' saved')
                      return true
                    } catch (error) {
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : 'Unable to save material'
                      )
                      await screen.refetch()
                      return false
                    }
                  }}
                />
              ))}
            </div>
          ) : s.kind === 'wheel' ? (
            <Suspense>
              <Wheel wheel={s.wheel} visual={s.visual} project />
            </Suspense>
          ) : (
            <div className='space-y-4'>
              <Countdown data={s} />
              <BoardView
                rows={s.people}
                project={s.kind === 'board'}
                fgd={s.fgd}
                games={s.games}
              />
            </div>
          )}
        </>
      )}
    </main>
  )
}
