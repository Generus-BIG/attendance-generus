import { useState } from 'react'
import {
  ArrowRightLeft,
  ChevronDown,
  Shuffle,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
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
import { PresentationDraw } from './presentation-draw'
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
  const { event: e, mode, run, readonly, saving } = props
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
  const [setup, showSetup] = useState(!b.live || !!b.draft)
  const fgd = mode === 'fgd'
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
  const [removing, setRemoving] = useState<string>()
  const [distribute, setDistribute] = useState(false)
  const removalPool = removing?.startsWith('A') ? 'A' : 'G'
  const remaining =
    doc?.codes.filter((c) => c !== removing && c.startsWith(removalPool))
      .length ?? 0
  const affected = people.filter(
    (p) =>
      removing &&
      doc?.members[p.id] === removing &&
      pool(mode, p) === removalPool
  ).length
  const canDistribute = remaining > 0 && affected > 0
  async function deleteGroup() {
    if (!removing || locked || saving) return
    if (
      await edit(
        distribute && canDistribute ? 'deleteAndDistribute' : 'deleteGroup',
        { code: removing }
      )
    ) {
      change((current) => ({ ...current, [removalPool]: remaining }))
      setRemoving(undefined)
      set('')
    }
  }
  const planned = doc?.codes.filter((c) => c.startsWith('G')) ?? []
  const complete = planned.filter(
    (c) =>
      doc?.materials?.[c]?.caseStudy.trim() && doc.materials[c].questions.trim()
  )
  const assigned = !!doc && Object.keys(doc.members).length > 0
  const committee = people
    .filter((p) => p.staff && p[mode])
    .sort((a, b) => Number(b.here) - Number(a.here))
  const available = committee.filter((p) => !doc?.pics[p.id])
  const allocated = committee.filter((p) => doc?.pics[p.id])
  const poolSizes = pools.map(
    (k) => people.filter((p) => pool(mode, p) === k).length
  )
  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center gap-3'>
        <h2 className='text-lg font-semibold'>{modeNames[mode]} groups</h2>
        <Badge variant='secondary'>
          {b.late === 'locked'
            ? 'Locked'
            : b.draft
              ? 'Draft'
              : b.live
                ? 'Published'
                : 'Unassigned'}
        </Badge>
        <div className='flex flex-wrap items-center gap-2 sm:ms-auto'>
          {doc && <ExportGroups event={e} mode={mode} doc={doc} />}
          {fgd && (e.status === 'prep' || e.status === 'open') && (
            <PresentationDraw key={e.id} {...props} />
          )}
        </div>
      </div>
      {fgd && e.status === 'open' && <Countdown data={e} panel={props} />}
      {!readonly && (
        <div className='rounded-xl border'>
          <div className='flex flex-wrap items-center justify-between gap-3 px-4 py-3'>
            {fgd && !locked ? (
              <Button
                variant='ghost'
                className='-ms-2 h-11 px-2 sm:h-9'
                aria-expanded={setup}
                onClick={() => showSetup(!setup)}
              >
                <ChevronDown className={setup ? '' : '-rotate-90'} /> Group
                setup
              </Button>
            ) : (
              <h3 className='text-sm font-semibold'>
                {locked ? 'Assignments locked' : 'Group setup'}
              </h3>
            )}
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
          </div>
          {!locked && (!fgd || setup) && (
            <div
              className={
                fgd
                  ? 'grid border-t @3xl/content:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]'
                  : 'grid gap-4 border-t p-4'
              }
            >
              <div
                className={
                  fgd ? 'grid content-start gap-4 p-4 @3xl/content:p-5' : ''
                }
              >
                <div className='grid gap-3'>
                  {pools.map((k, i) => (
                    <label
                      className='flex flex-wrap items-center justify-between gap-2 text-sm'
                      key={k}
                    >
                      <span className='grid gap-1'>
                        <span className='font-semibold'>
                          {mode === 'games' ? 'All categories' : poolNames[k]}
                        </span>
                        <span className='text-muted-foreground'>
                          {poolSizes[i]} checked in
                        </span>
                      </span>
                      <span className='flex items-center gap-2'>
                        <Input
                          type='number'
                          min={1}
                          max={999}
                          value={rules[k] || ''}
                          className='h-11 w-20 sm:h-9'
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
                  <div className='flex flex-wrap items-center gap-3 border-t pt-4'>
                    <div className='min-w-44 flex-1 text-sm'>
                      <p className='font-semibold'>
                        GPN materials
                        {planned.length
                          ? ' · ' +
                            complete.length +
                            ' of ' +
                            planned.length +
                            ' ready'
                          : ''}
                      </p>
                      <p className='mt-1 text-muted-foreground'>
                        Prepare case studies and questions before check-in.
                      </p>
                    </div>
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
                      {planned.length
                        ? 'Update GPN groups'
                        : 'Prepare GPN groups'}
                    </Button>
                  </div>
                )}
              </div>
              <div
                className={
                  fgd
                    ? 'grid content-start gap-4 border-t p-4 @3xl/content:border-s @3xl/content:border-t-0 @3xl/content:p-5'
                    : 'grid gap-3'
                }
              >
                <fieldset>
                  <legend className='mb-1 text-sm font-semibold'>
                    Balance members by
                  </legend>
                  <div className='grid grid-cols-2 gap-x-3 text-sm @lg/content:flex @lg/content:flex-wrap @lg/content:gap-x-5'>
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
                  </div>
                </fieldset>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <Check
                    value={rules.required}
                    set={(v) => change({ ...rules, required: v })}
                  >
                    Require PICs
                  </Check>
                  {doc && (
                    <Button
                      variant='outline'
                      disabled={
                        saving ||
                        !available.length ||
                        !doc.codes.some(
                          (code) => !Object.values(doc.pics).includes(code)
                        )
                      }
                      onClick={() => edit('autoPics')}
                    >
                      Fill empty PIC slots
                    </Button>
                  )}
                </div>
                <div className='flex flex-col gap-2 border-t pt-4 @lg/content:flex-row @lg/content:flex-wrap'>
                  {doc && fgd && !doc.codes.some((c) => c.startsWith('A')) && (
                    <Button
                      variant='outline'
                      disabled={
                        saving ||
                        !Number.isInteger(rules.A) ||
                        rules.A < 1 ||
                        rules.A > 999
                      }
                      onClick={() => edit('plan', { pool: 'A', rules })}
                    >
                      Prepare APR and AR groups
                    </Button>
                  )}
                  {doc && mode === 'fgd' && (
                    <Pick
                      className='h-11 sm:h-9'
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
                    className='h-11 sm:h-9'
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
                    <Button
                      variant='outline'
                      onClick={() => edit('plan', { rules })}
                    >
                      Assign PICs first
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {doc && (
        <>
          <div className='flex flex-wrap items-center gap-3'>
            <Input
              type='search'
              className='sm:max-w-xs'
              aria-label='Search names or codes'
              value={q}
              onChange={(x) => set(x.target.value)}
              placeholder='Search names or codes'
            />
            <span className='text-sm'>
              {Object.keys(doc.members).length} members · {missing.length}{' '}
              {missing.length === 1 ? 'group' : 'groups'} without a checked-in
              PIC {doc.rules.required ? '(required)' : ''}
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
              Attendance changed. You can still edit PICs. Refresh the draft
              before moving members or publishing.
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
                      {fgd && !locked && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          className='shrink-0 text-muted-foreground hover:text-destructive'
                          aria-label={'Delete group ' + code}
                          title={'Delete group ' + code}
                          disabled={saving}
                          onClick={() => {
                            setDistribute(false)
                            setRemoving(code)
                          }}
                        >
                          <Trash2 />
                        </Button>
                      )}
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
                          {!locked && (
                            <Button
                              size='icon'
                              disabled={saving}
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
                      {!locked && (
                        <div className='flex gap-1'>
                          <Pick
                            className='min-w-0 flex-1'
                            disabled={
                              saving ||
                              !committee.some((p) => doc.pics[p.id] !== code)
                            }
                            aria-label={'Select PIC ' + code}
                            value=''
                            onChange={(x) => {
                              const person = x.target.value
                              const from = doc.pics[person]
                              edit(
                                'pic',
                                { code, person, from },
                                from
                                  ? 'Move ' +
                                      e.people[person].name +
                                      ' from ' +
                                      displayCode(mode, from) +
                                      ' to ' +
                                      displayCode(mode, code) +
                                      '?'
                                  : undefined
                              )
                            }}
                          >
                            <option value='' disabled>
                              {available.length
                                ? 'Choose committee member'
                                : allocated.some((p) => doc.pics[p.id] !== code)
                                  ? 'Move an assigned PIC'
                                  : 'No available committee'}
                            </option>
                            {available.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} · {p.origin}{' '}
                                {!p.here && '(not checked in)'}
                              </option>
                            ))}
                            {allocated.some((p) => doc.pics[p.id] !== code) && (
                              <optgroup label='Move from another group'>
                                {allocated
                                  .filter((p) => doc.pics[p.id] !== code)
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {displayCode(mode, doc.pics[p.id])} ·{' '}
                                      {p.name} {!p.here && '(not checked in)'}
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                          </Pick>
                          <Button
                            variant='ghost'
                            size='icon'
                            disabled={saving}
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
          {removing && doc.codes.includes(removing) && !locked && (
            <Modal
              title={'Delete ' + removing + ' from the draft?'}
              desc={
                'PIC assignments removed: ' +
                Object.values(doc.pics).filter((c) => c === removing).length +
                '. Published groups stay unchanged until you publish again.'
              }
              close={() => setRemoving(undefined)}
            >
              {removalPool === 'G' && (
                <p className='text-sm'>
                  This also deletes the group�s case study and discussion
                  questions.
                </p>
              )}
              {canDistribute && (
                <Check value={distribute} set={setDistribute}>
                  Distribute members across remaining{' '}
                  {removalPool === 'A' ? 'APR / AR' : 'GPN'} groups
                </Check>
              )}
              <Hint>
                {!remaining && 'This is the last group in its pool. '}
                {affected === 0
                  ? 'No eligible members to move.'
                  : distribute && canDistribute
                    ? 'Eligible members (' +
                      affected +
                      ') will join the smallest groups first. Everyone else stays in place.'
                    : 'Eligible members returning to Unassigned: ' +
                      affected +
                      '.'}
              </Hint>
              <div className='flex flex-wrap justify-end gap-2'>
                <Button
                  variant='outline'
                  onClick={() => setRemoving(undefined)}
                >
                  Cancel
                </Button>
                <Button
                  variant='destructive'
                  disabled={saving}
                  onClick={deleteGroup}
                >
                  {distribute && canDistribute
                    ? 'Delete and distribute'
                    : 'Delete group'}
                </Button>
              </div>
            </Modal>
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
