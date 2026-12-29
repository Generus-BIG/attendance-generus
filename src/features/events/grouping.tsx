import { useState } from 'react'
import { ArrowRightLeft, Shuffle, UserPlus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Check, Hint, Modal, Pick } from './controls'
import { ExportGroups } from './export-groups'
import { MaterialEditor } from './materials'
import { MemberGrip } from './member-grip'
import {
  type Panel,
  type Mode,
  type Rules,
  type Person,
  type Division,
  displayCode,
  modeNames,
  genderLabel,
  pool,
  publicationChanges,
  sortedPeople,
} from './model'
import { StaffPicker } from './people'
import { Countdown } from './timer'

type GroupProps = Panel & { mode: Mode }
function Move({
  person: p,
  doc,
  mode,
  event,
  close,
  run,
}: GroupProps & { person: Person; doc: Division; close: () => void }) {
  const codes = doc.codes.filter(
    (c) => c.startsWith(pool(mode, p)) && c !== doc.members[p.id]
  )
  const [code, set] = useState(codes[0])
  const [other, swap] = useState('')
  const to = Object.keys(doc.members).filter((k) => doc.members[k] === code)
  return (
    <Modal
      title={'Move ' + p.name}
      desc='Changes stay in the draft. Check group size and gender balance before publishing.'
      close={close}
    >
      <Pick
        aria-label='Destination'
        value={code}
        onChange={(e) => {
          set(e.target.value)
          swap('')
        }}
      >
        {codes.map((c) => (
          <option key={c} value={c}>
            {displayCode(mode, c)}
          </option>
        ))}
      </Pick>
      {doc.members[p.id] && (
        <Pick
          aria-label='Swap with'
          value={other}
          onChange={(e) => swap(e.target.value)}
        >
          <option value=''>Move without swapping</option>
          {to.map((k) => (
            <option key={k} value={k}>
              Swap with {event.people[k]?.name}
            </option>
          ))}
        </Pick>
      )}
      <Hint>
        {code && displayCode(mode, code)} will have{' '}
        {to.length + (other ? 0 : 1)} members.
      </Hint>
      <Button
        disabled={!code}
        onClick={async () => {
          if (
            await run(
              'board',
              {
                mode,
                op: 'move',
                person: p.id,
                code,
                other: other || undefined,
              },
              'Continue even if this changes group balance?'
            )
          )
            close()
        }}
      >
        Save to draft
      </Button>
    </Modal>
  )
}
const poolNames = { A: 'A · APR and AR', G: 'G · GPN A and GPN B' }
export function Grouping(props: GroupProps) {
  const { event: e, mode, run, readonly } = props
  const b = e.boards[mode],
    doc = b.draft ?? b.live
  const people = sortedPeople(e)
  const pools: ('A' | 'G')[] = mode === 'fgd' ? ['A', 'G'] : ['G']
  const [rules, change] = useState<Rules>(() => ({
    A: 1,
    G: 1,
    gender: true,
    category: true,
    origin: false,
    required: mode === 'fgd',
    ...e.config.defaults?.[mode],
    ...doc?.rules,
  }))
  const [pic, add] = useState<string>()
  const [moving, move] = useState<Person>()
  const [q, set] = useState('')
  const [scope, choose] = useState('')
  const locked = b.late === 'locked' || readonly
  const stale = !!b.draft && b.stale
  const edit = (op: string, data: object = {}, message?: string) =>
    run('board', { mode, op, ...data }, message)
  const unassigned = people.filter(
    (p) => p.here && !p.staff && !doc?.members[p.id]
  )
  const missing =
    doc?.codes.filter(
      (code) =>
        !Object.entries(doc.pics).some(
          ([id, c]) => c === code && e.people[id]?.here
        )
    ) ?? []
  const planned = doc?.codes.filter((c) => c.startsWith('G')) ?? []
  const complete = planned.filter(
    (c) =>
      doc?.materials?.[c]?.caseStudy.trim() && doc.materials[c].questions.trim()
  )
  const assigned = !!doc && Object.keys(doc.members).length > 0
  const available = people.filter((p) => p.staff && p[mode] && !doc?.pics[p.id])
  const poolSizes = pools.map(
    (k) => people.filter((p) => pool(mode, p) === k).length
  )
  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center gap-3'>
        <h2 className='text-lg font-semibold'>Groups for {modeNames[mode]}</h2>
        <Badge variant='secondary'>
          {b.late === 'locked'
            ? 'Locked'
            : b.draft
              ? 'Draft'
              : b.live
                ? 'Published'
                : 'Unassigned'}
        </Badge>
        {doc && <ExportGroups event={e} mode={mode} doc={doc} />}
        {!readonly && (
          <label className='flex flex-wrap items-center gap-2 text-sm sm:ms-auto'>
            Late arrivals
            <Pick
              value={b.late}
              onChange={(x) =>
                edit(
                  'late',
                  { late: x.target.value },
                  'Change how late arrivals are handled? Automatic placement includes everyone waiting.'
                )
              }
            >
              <option value='auto'>Automatic</option>
              <option value='manual'>Manual</option>
              <option value='locked'>Locked</option>
            </Pick>
          </label>
        )}
      </div>
      {mode === 'fgd' && e.status === 'open' && (
        <Countdown data={e} panel={props} />
      )}
      {!locked && (
        <div className='space-y-3 rounded-lg border p-4'>
          <div className='flex flex-wrap items-end gap-5'>
            {pools.map((k, i) => (
              <label className='grid gap-1 text-sm' key={k}>
                <b>{mode === 'games' ? 'All categories' : poolNames[k]}</b>
                <span className='text-muted-foreground'>
                  {poolSizes[i]} checked in{' '}
                  {!poolSizes[i] ? '· skipped in the draw' : ''}
                </span>
                <span className='flex items-center gap-2'>
                  <Input
                    type='number'
                    min={1}
                    max={999}
                    value={rules[k] || ''}
                    className='w-20'
                    onChange={(x) =>
                      change({ ...rules, [k]: Number(x.target.value) })
                    }
                  />
                  groups
                </span>
              </label>
            ))}
          </div>
          {mode === 'fgd' && (
            <div className='flex flex-wrap items-center gap-3 border-y py-3'>
              <Button
                variant='outline'
                disabled={
                  !Number.isInteger(rules.G) ||
                  rules.G < 1 ||
                  rules.G === planned.length ||
                  rules.G > 999
                }
                onClick={() =>
                  edit(
                    'plan',
                    { pool: 'G', rules },
                    planned.length
                      ? 'Change the GPN group count? Existing groups keep their members, PICs and materials.'
                      : undefined
                  )
                }
              >
                {planned.length ? 'Update GPN groups' : 'Prepare GPN groups'}
              </Button>
              <div className='min-w-48 flex-1 text-sm'>
                <b>
                  {planned.length
                    ? complete.length +
                      ' of ' +
                      planned.length +
                      ' materials complete'
                    : 'Prepare materials before check-in'}
                </b>
                <Hint>
                  Add a case study and discussion questions to each GPN group.
                  Assign members later.
                </Hint>
              </div>
            </div>
          )}
          <div className='flex flex-wrap gap-x-5 text-sm'>
            <span className='self-center font-medium'>Balance</span>
            <Check value set={() => {}} disabled>
              Group size
            </Check>
            {(['gender', 'category', 'origin'] as const).map((k) => (
              <Check
                key={k}
                value={rules[k]}
                set={(v) => change({ ...rules, [k]: v })}
              >
                {
                  {
                    gender: 'Gender',
                    category: 'Category',
                    origin: 'Home group',
                  }[k]
                }
              </Check>
            ))}
            <Check
              value={rules.required}
              set={(v) => change({ ...rules, required: v })}
            >
              Require PICs
            </Check>
          </div>
          <div className='flex flex-wrap gap-2'>
            {doc && mode === 'fgd' && (
              <Pick
                aria-label='Shuffle scope'
                value={scope}
                onChange={(x) => choose(x.target.value)}
              >
                <option value=''>Both pools</option>
                <option value='A'>APR and AR</option>
                <option value='G'>GPN A and GPN B</option>
              </Pick>
            )}
            <Button
              disabled={
                scope
                  ? !poolSizes[pools.findIndex((k) => k === scope)]
                  : !poolSizes.some(Boolean)
              }
              onClick={() =>
                edit(
                  'generate',
                  { rules, pool: scope || undefined },
                  assigned
                    ? 'Reshuffle these members? Manual placements will be replaced. Eligible PICs will stay assigned.'
                    : undefined
                )
              }
            >
              <Shuffle /> {assigned ? 'Reshuffle' : 'Shuffle members'}
            </Button>
            {!doc && mode === 'games' && (
              <Button variant='outline' onClick={() => edit('plan', { rules })}>
                Assign PICs first
              </Button>
            )}
            {doc && !stale && (
              <Button variant='outline' onClick={() => edit('autoPics')}>
                Fill empty PIC slots
              </Button>
            )}
          </div>
        </div>
      )}
      {doc && (
        <>
          <div className='flex flex-wrap items-center gap-3'>
            <Input
              type='search'
              className='max-w-xs'
              aria-label='Search names or codes'
              value={q}
              onChange={(x) => set(x.target.value)}
              placeholder='Search names or codes'
            />
            <span className='text-sm'>
              {Object.keys(doc.members).length} members · {missing.length}{' '}
              without a checked-in PIC {doc.rules.required ? '(required)' : ''}
            </span>
            {b.draft?.undo && !locked && !stale && (
              <Button
                variant='outline'
                title={e.people[b.draft.undo.person]?.name}
                onClick={() => edit('undo')}
              >
                Undo last move
              </Button>
            )}
            {b.draft && !locked && (
              <Button
                className='sm:ms-auto'
                disabled={
                  stale ||
                  !assigned ||
                  unassigned.some((p) => pool(mode, p)) ||
                  e.status !== 'open' ||
                  (doc.rules.required && !!missing.length)
                }
                onClick={() =>
                  edit(
                    'publish',
                    {},
                    'Publish ' +
                      modeNames[mode] +
                      '? ' +
                      publicationChanges(b.live, doc) +
                      '.'
                  )
                }
              >
                Publish
              </Button>
            )}
          </div>
          {e.status === 'prep' && (
            <Hint>Start the event to publish assignments.</Hint>
          )}
          {stale && (
            <p role='alert' className='rounded-md bg-muted p-3 text-sm'>
              Attendance changed. Refresh the draft before continuing. Published
              groups remain on the board.
            </p>
          )}
          {(!!unassigned.length || stale) && (
            <div className='space-y-2 border-y py-3 text-sm'>
              <b>Unassigned ({unassigned.length})</b>
              {!locked && (
                <Button
                  variant='outline'
                  className='ms-2'
                  onClick={() => edit('refresh')}
                >
                  Refresh draft
                </Button>
              )}
              <div className='flex max-h-40 flex-wrap gap-2 overflow-y-auto'>
                {unassigned.map((p) => (
                  <Button
                    variant='secondary'
                    size='sm'
                    key={p.id}
                    disabled={
                      locked ||
                      stale ||
                      !pool(mode, p) ||
                      !doc.codes.some((c) => c.startsWith(pool(mode, p)))
                    }
                    onClick={() => move(p)}
                  >
                    {p.name}
                    {!pool(mode, p) && ' · Review category'}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {mode === 'fgd' && assigned && !locked && !stale && (
            <Hint>
              Drag a name to another group with the same prefix. Use the arrows
              to swap members.
            </Hint>
          )}
          <div className='grid gap-4 @xl/content:grid-cols-2 @5xl/content:grid-cols-3'>
            {doc.codes
              .slice()
              .sort()
              .map((code) => {
                const members = people.filter((p) => doc.members[p.id] === code)
                const pics = Object.entries(doc.pics)
                  .filter(([, c]) => c === code)
                  .map(([id]) => e.people[id])
                  .filter(Boolean)
                const matches = (name: string) =>
                  name.toLowerCase().includes(q.toLowerCase())
                if (
                  !matches(code) &&
                  ![...members, ...pics].some((p) => matches(p.name))
                )
                  return null
                return (
                  <section
                    key={code}
                    data-fgd-group={mode === 'fgd' ? code : undefined}
                    className='min-w-0 rounded-lg border data-[drop=true]:bg-accent data-[drop=true]:ring-2 data-[drop=true]:ring-primary'
                  >
                    <header className='flex items-center gap-3 border-b px-4 py-3'>
                      <h3 className='text-xl font-semibold tabular-nums'>
                        {displayCode(mode, code)}
                      </h3>
                      <span className='ms-auto text-sm'>
                        {members.length} members ·{' '}
                        {members.filter((p) => p.gender === 'L').length} M /{' '}
                        {members.filter((p) => p.gender === 'P').length} F
                      </span>
                    </header>
                    <div className='space-y-2 bg-muted/40 p-3 text-sm'>
                      {pics.map((p) => (
                        <div
                          key={p.id}
                          className='flex items-center justify-between'
                        >
                          <span>
                            PIC {p.name} {!p.here && '· Not checked in'}
                          </span>
                          {!locked && !stale && (
                            <Button
                              size='icon'
                              variant='ghost'
                              aria-label={'Remove ' + p.name}
                              onClick={() =>
                                edit(
                                  'pic',
                                  { person: p.id },
                                  'Remove PIC assignment for ' + p.name + '?'
                                )
                              }
                            >
                              <X />
                            </Button>
                          )}
                        </div>
                      ))}
                      {!pics.length && <span>No PIC assigned</span>}
                      {!locked && !stale && (
                        <div className='flex gap-1'>
                          <Pick
                            className='flex-1'
                            aria-label={'Select PIC ' + code}
                            value=''
                            onChange={(x) =>
                              edit('pic', { code, person: x.target.value })
                            }
                          >
                            <option value='' disabled>
                              Choose committee member
                            </option>
                            {available.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} · {p.origin}{' '}
                                {!p.here && '(not checked in)'}
                              </option>
                            ))}
                          </Pick>
                          <Button
                            variant='ghost'
                            size='icon'
                            title='Add from census'
                            aria-label={'Add PIC from census ' + code}
                            onClick={() => add(code)}
                          >
                            <UserPlus />
                          </Button>
                        </div>
                      )}
                    </div>
                    {mode === 'fgd' && code.startsWith('G') && (
                      <MaterialEditor
                        code={code}
                        value={doc.materials?.[code]}
                        save={
                          locked
                            ? undefined
                            : (data) => edit('material', { code, ...data })
                        }
                      />
                    )}
                    <ul className='divide-y px-4 text-sm'>
                      {members.map((p) => (
                        <li key={p.id} className='flex items-center gap-2 py-2'>
                          {mode === 'fgd' &&
                            !locked &&
                            !stale &&
                            doc.codes.some(
                              (c) => c !== code && c[0] === code[0]
                            ) && (
                              <MemberGrip
                                name={p.name}
                                source={code}
                                onOpen={() => move(p)}
                                onDrop={(target) =>
                                  void edit(
                                    'move',
                                    { person: p.id, code: target },
                                    'Move ' +
                                      p.name +
                                      ' from ' +
                                      code +
                                      ' to ' +
                                      target +
                                      ' in the FGD draft?'
                                  )
                                }
                              />
                            )}
                          <span className='min-w-0 flex-1 break-words'>
                            {p.name}
                            <span className='block text-xs text-muted-foreground'>
                              {p.category} · {p.origin} ·{' '}
                              {genderLabel(p.gender)}
                            </span>
                          </span>
                          {!locked &&
                            !stale &&
                            doc.codes.some(
                              (c) => c !== code && c.startsWith(code[0])
                            ) && (
                              <Button
                                size='icon'
                                variant='ghost'
                                aria-label={'Move or swap ' + p.name}
                                onClick={() => move(p)}
                              >
                                <ArrowRightLeft />
                              </Button>
                            )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
          </div>
          {moving && (
            <Move
              {...props}
              person={moving}
              doc={doc}
              close={() => move(undefined)}
            />
          )}
          {pic && (
            <StaffPicker
              {...props}
              close={() => add(undefined)}
              pic={{ code: pic, mode }}
            />
          )}
        </>
      )}
    </div>
  )
}
