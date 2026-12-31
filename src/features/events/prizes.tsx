import { useState, useRef, useEffect } from 'react'
import { Plus, Trash2, RotateCw, Maximize, Minimize } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { enableAudio } from './audio'
import { Check, Hint, Modal, Pick } from './controls'
import { eventMessage } from './messages'
import {
  categories,
  type Draw,
  type Wheel as DrawPreview,
  type Panel,
  type Prize,
  policies,
  sortedPeople,
  toggle,
} from './model'
import { adminResults, previewDraw } from './tools'
import Wheel from './wheel'

function NewPrize({ event: e, run, close }: Panel & { close: () => void }) {
  const [p, set] = useState<Prize>({
    title: '',
    count: 1,
    gender: '',
    regular: true,
    staff: true,
    categories: [],
    exclude: [],
  })
  const [search, filter] = useState('')
  const patch = (delta: Partial<Prize>) => set({ ...p, ...delta })
  return (
    <Modal
      close={close}
      title='Add prize'
      desc='Choose the prize, winner count and eligibility.'
    >
      <form
        className='grid gap-3 text-sm'
        onSubmit={async (x) => {
          x.preventDefault()
          if (await run('round', p)) close()
        }}
      >
        <label>
          Prize name
          <Input
            required
            maxLength={100}
            value={p.title}
            onChange={(x) => patch({ title: x.target.value })}
          />
        </label>
        <label>
          Winners per draw
          <Input
            type='number'
            min={1}
            max={100}
            required
            value={p.count || ''}
            onChange={(x) => patch({ count: Number(x.target.value) })}
          />
        </label>
        <div className='flex gap-4'>
          <Check value={p.regular} set={(v) => patch({ regular: v })}>
            Participants
          </Check>
          <Check value={p.staff} set={(v) => patch({ staff: v })}>
            Committee
          </Check>
        </div>
        <Pick
          aria-label='Gender'
          value={p.gender}
          onChange={(x) => patch({ gender: x.target.value })}
        >
          <option value=''>All genders</option>
          <option value='L'>Male</option>
          <option value='P'>Female</option>
        </Pick>
        <details>
          <summary className='cursor-pointer'>
            Categories ({p.categories.length || 'all'})
          </summary>
          <div className='grid grid-cols-2'>
            {categories.map((c) => (
              <Check
                key={c}
                value={p.categories.includes(c)}
                set={() => patch({ categories: toggle(p.categories, c) })}
              >
                {c}
              </Check>
            ))}
          </div>
        </details>
        <details>
          <summary className='cursor-pointer'>
            Exclude ({p.exclude.length})
          </summary>
          <Input
            placeholder='Search by name'
            value={search}
            onChange={(x) => filter(x.target.value)}
          />
          <div className='max-h-40 overflow-y-auto'>
            {sortedPeople(e)
              .filter((x) =>
                x.name.toLowerCase().includes(search.toLowerCase())
              )
              .map((x) => (
                <Check
                  key={x.id}
                  value={p.exclude.includes(x.id)}
                  set={() => patch({ exclude: toggle(p.exclude, x.id) })}
                >
                  {x.name} · {x.origin}
                </Check>
              ))}
          </div>
        </details>
        <Button type='submit'>Save prize</Button>
      </form>
    </Modal>
  )
}
function History({ event: e }: Panel) {
  const [round, select] = useState('')
  const list = e.draws.filter((d) => !round || d.round_id === round)
  return (
    <>
      <Pick
        value={round}
        aria-label='Filter prizes'
        onChange={(x) => select(x.target.value)}
      >
        <option value=''>All prizes</option>
        {e.rounds.map((r, i) => (
          <option key={r.id} value={r.id}>
            {i + 1}. {r.settings.title}
          </option>
        ))}
      </Pick>
      {!list.length && <Hint>No draws yet.</Hint>}
      {list.map((d) => {
        const r = e.rounds.find((x) => x.id === d.round_id)?.settings
        return (
          <div
            className='grid gap-2 border-b py-4 text-sm sm:grid-cols-3'
            key={d.id}
          >
            <div>
              <b>{d.name}</b> · {d.origin}
              <div>
                {d.staff ? 'Committee' : 'Participant'} · {d.category}{' '}
                {d.label !== d.name && '· ' + d.label}
              </div>
            </div>
            <div>
              {r?.title} #{d.slot}
              <div>
                {
                  {
                    pending: 'Pending confirmation',
                    rejected: 'Redrawn',
                    confirmed: 'Confirmed',
                  }[d.status]
                }{' '}
                {d.reason && '· ' + d.reason}
              </div>
              {d.previous && (
                <div>
                  Replaces {e.draws.find((x) => x.id === d.previous)?.name}
                </div>
              )}
              {!e.people[d.person]?.here && <b>Attendance corrected</b>}
            </div>
            <div className='break-all text-muted-foreground'>
              {new Date(d.drawn_at).toLocaleString('en-GB')}
              <div>Operator {d.operator_id}</div>
            </div>
          </div>
        )
      })}
    </>
  )
}
export default function PrizePage(props: Panel & { history: boolean }) {
  const { event: e, run, readonly } = props
  const pending = e.draws.filter((d) => d.status === 'pending')
  const [selected, pick] = useState('')
  const [add, show] = useState(false)
  const [candidate, replace] = useState<Draw>()
  const [reason, write] = useState('')
  const [block, ban] = useState(false)
  const [replay, again] = useState(0)
  const [finished, finish] = useState('')
  const [skip, reveal] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const [practice, practiceMode] = useState(false)
  const [simulation, showSimulation] = useState<DrawPreview | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [full, present] = useState(false)
  useEffect(() => {
    function exit() {
      if (!document.fullscreenElement) present(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') exit()
    }
    document.addEventListener('fullscreenchange', exit)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', exit)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  if (props.history) return <History {...props} />
  const r =
    e.rounds.find((x) => x.id === (pending[0]?.round_id || selected)) ??
    e.rounds[e.rounds.length - 1]
  const attempts = e.draws.filter((d) => d.round_id === r?.id)
  const slots =
    Number(r?.settings.count) -
    attempts.filter((a) => a.status === 'confirmed').length
  const eligible = Object.entries(e.eligible[r?.id] ?? {})
  const names = eligible
    .filter(([, reason]) => !reason)
    .map(([id]) => e.people[id]?.name)
  const excluded = eligible.filter(([, reason]) => reason)
  const visual = e.config.visual
  const wheel = practice
    ? simulation
    : attempts.length && attempts[0].id === e.draws[0]?.id
      ? adminResults(e.wheel, attempts, visual.numbers)
      : null
  const done = skip || finished === wheel?.at || !wheel
  const spin = async () => {
    enableAudio()
    again(0)
    reveal(false)
    finish('')
    if (practice) {
      const candidates = eligible
        .filter(([, why]) => !why)
        .map(([id]) => e.people[id])
      showSimulation(
        previewDraw(
          candidates,
          Math.min(candidates.length, r.settings.count),
          { ...visual, category: true },
          r.settings.title
        )
      )
      return
    }
    setDrawing(true)
    setFailed(false)
    try {
      setFailed(
        !(await run(attempts.length ? 'retry' : 'spin', { round: r.id }))
      )
    } finally {
      setDrawing(false)
    }
  }
  const exitStage = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    present(false)
  }
  const close = () => {
    replace(undefined)
    write('')
    ban(false)
  }
  return (
    <div className='grid gap-6 @4xl/content:grid-cols-[minmax(0,1.2fr)_minmax(320px,1fr)]'>
      <div
        ref={stage}
        className={
          full
            ? 'fixed inset-0 z-[70] grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] bg-background px-4 pt-2 text-foreground'
            : 'min-w-0'
        }
      >
        <div className='flex items-center justify-between gap-3'>
          {practice && (
            <strong className='rounded-md bg-muted px-3 py-2 text-sm'>
              Rehearsal · Not saved
            </strong>
          )}
          <h2 className='min-w-0 flex-1 truncate text-lg font-semibold'>
            {visual.title ? e.config.title : 'Prize draw'}
          </h2>
          <Button
            variant='outline'
            size='icon'
            aria-label={full ? 'Exit full screen' : 'Full screen'}
            onClick={() => {
              if (full) {
                exitStage()
              } else {
                enableAudio()
                present(true)
                void stage.current?.requestFullscreen?.().catch(() => undefined)
              }
            }}
          >
            {full ? <Minimize /> : <Maximize />}
          </Button>
        </div>
        <div className={full ? 'h-full min-h-0' : ''}>
          <Wheel
            key={replay}
            wheel={wheel}
            project={full}
            preview={
              visual.numbers
                ? names.map((_, i) => String(i + 1).padStart(3, '0'))
                : names
            }
            visual={visual}
            replay={!!replay}
            onFinish={() => finish(wheel?.at ?? '')}
          />
        </div>
        {full && (
          <div
            className='flex flex-wrap items-center justify-center gap-3 border-t py-3'
            aria-live='polite'
          >
            {!r ? (
              <Button
                onClick={() => {
                  exitStage()
                  show(true)
                }}
                disabled={readonly}
              >
                Add prize
              </Button>
            ) : !practice && pending.length ? (
              done ? (
                <Button onClick={exitStage}>
                  Review {pending.length}{' '}
                  {pending.length === 1 ? 'winner' : 'winners'}
                </Button>
              ) : (
                <span>Drawing…</span>
              )
            ) : (
              <>
                <Pick
                  aria-label='Full screen prize'
                  value={r.id}
                  className='max-w-[min(85vw,24rem)]'
                  disabled={drawing}
                  onChange={(x) => {
                    showSimulation(null)
                    pick(x.target.value)
                    again(0)
                    reveal(false)
                    setFailed(false)
                  }}
                >
                  {e.rounds.map((x, i) => (
                    <option key={x.id} value={x.id}>
                      {visual.prize ? x.settings.title : 'Prize ' + (i + 1)} ·{' '}
                      {x.settings.count}{' '}
                      {x.settings.count === 1 ? 'winner' : 'winners'}
                    </option>
                  ))}
                </Pick>
                <span className='text-sm text-muted-foreground'>
                  {practice
                    ? names.length + ' eligible'
                    : failed
                      ? 'Draw failed. Check the event details.'
                      : e.status !== 'open'
                        ? 'Event is not live'
                        : !slots
                          ? 'Prize awarded'
                          : names.length < slots
                            ? 'Not enough candidates'
                            : names.length + ' eligible'}
                </span>
                <Button
                  size='lg'
                  className='min-h-11 px-8'
                  disabled={
                    drawing ||
                    (practice
                      ? !done || !names.length
                      : readonly ||
                        e.status !== 'open' ||
                        !slots ||
                        names.length < slots)
                  }
                  onClick={spin}
                >
                  <RotateCw />
                  {practice
                    ? 'Practice spin'
                    : drawing
                      ? 'Drawing…'
                      : 'Spin wheel'}
                </Button>
              </>
            )}
          </div>
        )}
        {!full && wheel && (
          <div className='flex justify-center gap-2'>
            <Button
              variant='ghost'
              onClick={() => {
                enableAudio()
                finish('')
                reveal(false)
                again(replay + 1)
              }}
            >
              <RotateCw />
              Replay animation
            </Button>
            {!done && (
              <Button variant='outline' onClick={() => reveal(true)}>
                Show results
              </Button>
            )}
          </div>
        )}
      </div>
      <section hidden={full} className='min-w-0 space-y-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 className='text-lg font-semibold'>Prizes</h2>
          {!readonly && !practice && (
            <Button variant='outline' onClick={() => show(true)}>
              <Plus />
              Add prize
            </Button>
          )}
        </div>
        {r && (
          <Check
            value={practice}
            disabled={drawing || !done}
            set={(v) => {
              practiceMode(v)
              showSimulation(null)
              again(0)
              reveal(false)
              finish('')
            }}
          >
            Rehearsal mode
          </Check>
        )}
        {practice && (
          <Hint>
            Test the wheel with eligible names. No winners are saved or sent to
            the projector.
          </Hint>
        )}
        <Hint>
          {policies[e.config.policy]}{' '}
          {e.draws.length ? '· Locked' : '· Locks after the first draw'}
        </Hint>
        {!r ? (
          <Hint>Add a prize to review eligible participants.</Hint>
        ) : (
          <>
            <Pick
              className='w-full'
              disabled={!!pending.length}
              value={r.id}
              aria-label='Select prize'
              onChange={(x) => {
                showSimulation(null)
                pick(x.target.value)
                again(0)
                reveal(false)
              }}
            >
              {e.rounds.map((x, i) => (
                <option value={x.id} key={x.id}>
                  {i + 1}. {x.settings.title}
                </option>
              ))}
            </Pick>
            <p className='font-medium tabular-nums'>
              {names.length} eligible · {r.settings.count}{' '}
              {r.settings.count === 1 ? 'winner' : 'winners'}
            </p>
            <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
              <span>
                Categories ·{' '}
                {r.settings.categories?.join(', ') || 'All categories'}
              </span>
              {!readonly &&
                (attempts.length ? (
                  <Hint>Draw history prevents deletion.</Hint>
                ) : (
                  <Button
                    variant='outline'
                    className='text-destructive'
                    disabled={drawing || !done || props.saving}
                    onClick={async () => {
                      if (
                        await run(
                          'deletePrize',
                          { round: r.id },
                          'Delete “' +
                            r.settings.title +
                            '”? This permanently removes this prize and its eligibility rules.'
                        )
                      ) {
                        pick('')
                        practiceMode(false)
                        showSimulation(null)
                        again(0)
                        reveal(false)
                        finish('')
                      }
                    }}
                  >
                    <Trash2 /> Delete prize
                  </Button>
                ))}
            </div>
            <details className='text-sm'>
              <summary className='cursor-pointer'>
                {excluded.length} excluded
              </summary>
              <div className='max-h-48 overflow-auto'>
                {excluded.map(([id, why]) => (
                  <div className='border-b py-2' key={id}>
                    {e.people[id]?.name} · {eventMessage(why ?? '')}
                  </div>
                ))}
              </div>
            </details>
            {e.unresolved > 0 && (
              <Hint>{e.unresolved} attendance entries awaiting review.</Hint>
            )}
            {e.status === 'prep' && (
              <Hint>Start the event before drawing.</Hint>
            )}
            {practice && (
              <Button
                className='w-full'
                disabled={!done || !names.length}
                onClick={spin}
              >
                Practice spin
              </Button>
            )}
            {!practice && !pending.length && slots > 0 && (
              <>
                <Button
                  size='lg'
                  className='w-full'
                  disabled={
                    drawing ||
                    readonly ||
                    e.status !== 'open' ||
                    names.length < slots
                  }
                  onClick={spin}
                >
                  Spin wheel
                </Button>
                {names.length < slots && (
                  <Hint>
                    Not enough candidates for {slots} remaining prizes.
                  </Hint>
                )}
              </>
            )}
            {!slots && <Hint>All winners confirmed.</Hint>}
            {!practice &&
              done &&
              pending.map((d) => (
                <section className='space-y-2 rounded-lg border p-4' key={d.id}>
                  <p className='text-lg font-semibold'>
                    {d.label !== d.name ? d.label + ' · ' : ''}
                    {d.name}
                  </p>
                  <Hint>
                    {d.staff ? 'Committee' : 'Participant'} · {d.origin} ·{' '}
                    {d.category} · Prize {d.slot}
                  </Hint>
                  {!e.people[d.person]?.here && (
                    <p>Check attendance before confirming.</p>
                  )}
                  <div className='flex flex-wrap gap-2'>
                    <Button
                      disabled={readonly || !e.people[d.person]?.here}
                      onClick={() =>
                        run(
                          'confirm',
                          { id: d.id },
                          'Confirm ' +
                            d.name +
                            ' as winner of ' +
                            r.settings.title +
                            '?'
                        )
                      }
                    >
                      Confirm
                    </Button>
                    <Button
                      variant='outline'
                      disabled={readonly}
                      onClick={() => replace(d)}
                    >
                      Redraw
                    </Button>
                  </div>
                </section>
              ))}
          </>
        )}
      </section>
      {add && (
        <NewPrize
          {...props}
          close={() => {
            show(false)
            pick('')
            again(0)
            reveal(false)
          }}
        />
      )}
      {candidate && (
        <Modal
          title={'Redraw for ' + candidate.name + '?'}
          desc={
            names.length
              ? 'The previous result stays in history. Only this slot will be redrawn.'
              : 'No replacement available. This slot will stay open until someone qualifies.'
          }
          close={close}
        >
          <Input
            placeholder='Reason for redraw'
            value={reason}
            onChange={(x) => write(x.target.value)}
          />
          <Check value={block} set={ban}>
            Exclude from all future draws
          </Check>
          <Button
            disabled={!reason.trim()}
            onClick={async () => {
              enableAudio()
              again(0)
              reveal(false)
              if (await run('reroll', { id: candidate.id, reason, block }))
                close()
            }}
          >
            Redraw
          </Button>
        </Modal>
      )}
    </div>
  )
}
