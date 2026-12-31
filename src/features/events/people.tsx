import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Check, Hint, Modal, Pick } from './controls'
import { eventMessage } from './messages'
import {
  type Person,
  type Panel,
  type Mode,
  sortedPeople,
  modes,
  displayCode,
  modeNames,
  genderLabel,
  toggle,
} from './model'
import { directory } from './service'

export function StaffPicker({
  event,
  run,
  close,
  person,
  pic,
  saving,
}: Panel & {
  close: () => void
  person?: Person
  pic?: { mode: Mode; code: string }
}) {
  const [ids, select] = useState<string[]>(person ? [person.id] : [])
  const [q, set] = useState('')
  const [division, change] = useState(person?.division ?? '')
  const [fgd, setF] = useState(person?.fgd ?? true)
  const [games, setG] = useState(person?.games ?? true)
  const user = useAuthStore((s) => s.auth.user?.id)
  const search = useQuery({
    queryKey: ['events', user, event.id, 'directory', q],
    queryFn: () => directory(q),
    enabled: !person,
  })
  const affected = ids.filter((id) =>
    modes.some((m) => event.boards[m].live?.members[id])
  ).length
  async function submit() {
    const msg = pic
      ? 'Add to the committee and assign as PIC for ' +
        displayCode(pic.mode, pic.code) +
        '?'
      : 'Save ' +
        ids.length +
        (ids.length === 1 ? ' committee member?' : ' committee members?')
    if (
      await run(
        'staff',
        { ids, division, fgd, games, pic },
        msg +
          (affected
            ? ' ' + affected + ' people will be removed from published groups.'
            : '') +
          (person ? ' Unavailable PICs will be unassigned.' : '')
      )
    )
      close()
  }
  return (
    <Modal
      title={
        person
          ? person.name
          : pic
            ? 'Add PIC for ' + displayCode(pic.mode, pic.code)
            : 'Add committee from census'
      }
      desc={
        pic
          ? 'Select one new committee member. Use the group dropdown for existing committee members.'
          : 'Assignments apply to this event only. Check-in status comes from Absensi.'
      }
      close={close}
    >
      {!person && (
        <>
          <Input
            placeholder='Search the census'
            aria-label='Search the census'
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <div className='max-h-60 divide-y overflow-auto'>
            {search.error ? (
              <Hint>{search.error.message}</Hint>
            ) : search.data?.length ? (
              search.data.map((p) => (
                <Check
                  key={p.id}
                  value={ids.includes(p.id) || !!event.people[p.id]?.staff}
                  disabled={event.people[p.id]?.staff}
                  set={(checked) =>
                    select(pic ? (checked ? [p.id] : []) : toggle(ids, p.id))
                  }
                >
                  {p.name} · {p.category?.value} · {p.origin?.value}{' '}
                  {event.people[p.id]?.staff && ' (committee)'}
                </Check>
              ))
            ) : (
              <Hint>
                {search.isLoading ? 'Searching…' : 'No matches found.'}
              </Hint>
            )}
          </div>
        </>
      )}
      <label className='text-sm'>
        Division (optional)
        <Input
          value={division}
          onChange={(e) => change(e.target.value)}
          placeholder='Example facilitator'
        />
      </label>
      <div className='flex flex-wrap gap-4'>
        <Check value={fgd} set={setF} disabled={pic?.mode === 'fgd'}>
          Available for FGD
        </Check>
        <Check value={games} set={setG} disabled={pic?.mode === 'games'}>
          Available for Games
        </Check>
      </div>
      <Button disabled={saving || !ids.length} onClick={submit}>
        {person
          ? 'Save'
          : pic
            ? 'Add and assign'
            : 'Add ' +
              ids.length +
              (ids.length === 1 ? ' committee member' : ' committee members')}
      </Button>
      {person && (
        <Button
          variant='outline'
          onClick={async () => {
            if (
              await run(
                'removeStaff',
                { ids },
                'Remove PIC duties and return to the participant pool? Late arrival rules will apply.'
              )
            )
              close()
          }}
        >
          Remove from committee
        </Button>
      )}
    </Modal>
  )
}
export function People(props: Panel & { filter?: string }) {
  const { event: e, run, readonly } = props
  const [q, search] = useState('')
  const [filter, set] = useState(props.filter ?? 'all')
  const [edit, open] = useState<Person | null>()
  const prize = e.config.wheel ? e.rounds[e.rounds.length - 1] : undefined
  const eligibility = prize ? e.eligible[prize.id] : null
  const F = e.boards.fgd.live,
    G = e.boards.games.live
  const list = sortedPeople(e).filter((p) => {
    if (!p.name.toLowerCase().includes(q.toLowerCase())) return false
    switch (filter) {
      case 'eligible':
        return eligibility?.[p.id] === null
      case 'gamesAssigned':
        return !!G?.members[p.id]
      case 'fgdAssigned':
        return !!F?.members[p.id]
      case 'staff':
        return p.staff
      case 'staffHere':
        return p.staff && p.here
      case 'provisional':
        return p.here && p.provisional
      case 'here':
        return p.here
      case 'regular':
        return p.here && !p.staff
      case 'pic':
        return F?.pics[p.id] || G?.pics[p.id]
      case 'fgd':
      case 'games':
        return p.here && !p.staff && !e.boards[filter].live?.members[p.id]
      default:
        return true
    }
  })
  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap gap-2'>
        <Input
          className='min-w-36 flex-1 sm:max-w-xs'
          type='search'
          placeholder='Search by name'
          aria-label='Search by name'
          value={q}
          onChange={(v) => search(v.target.value)}
        />
        <Pick
          aria-label='Filter people'
          value={filter}
          onChange={(v) => set(v.target.value)}
        >
          {Object.entries({
            all: 'Everyone',
            staff: 'Committee',
            pic: 'Assigned PICs',
            staffHere: 'Committee present',
            here: 'Checked in',
            provisional: 'Pending approval',
            regular: 'Participants only',
            fgd: 'FGD unassigned',
            games: 'Games unassigned',
            gamesAssigned: 'Games assigned',
            fgdAssigned: 'FGD assigned',
            ...(prize ? { eligible: 'Eligible ' + prize.settings.title } : {}),
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Pick>
        {!readonly && (
          <Button className='sm:ms-auto' onClick={() => open(null)}>
            <UserPlus />
            Add committee members
          </Button>
        )}
      </div>
      <Hint>{list.length} people · Published duties and groups</Hint>
      {list.map((p) => (
        <div
          key={p.id}
          className='grid items-center gap-3 border-b pb-4 text-sm @3xl/content:grid-cols-[2fr_1fr_1fr_auto]'
        >
          <div>
            <strong>{p.name}</strong>
            <div className='text-muted-foreground'>
              {[
                p.category || 'Review category',
                p.origin,
                genderLabel(p.gender),
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <div>
            {p.staff ? 'Committee ' + (p.division || '') : 'Participant'}
            <div className='text-muted-foreground'>
              {p.here ? 'Checked in' : 'Not checked in'}
              {p.provisional && ' · Pending approval'}
              {p.blocked ? ' · Draw blocked' : ''}
              {prize && (
                <div>
                  {prize.settings.title} ·{' '}
                  {eventMessage(eligibility?.[p.id] ?? 'Eligible')}
                </div>
              )}
            </div>
          </div>
          <div>
            {modes
              .filter((m) => e.config[m])
              .map((m) => {
                const b = e.boards[m].live
                const show = (code: string) =>
                  m === 'games' ? code.slice(1) : code
                return (
                  <div key={m}>
                    {modeNames[m]}{' '}
                    {p.staff
                      ? b?.pics[p.id]
                        ? 'PIC ' + show(b.pics[p.id])
                        : p[m]
                          ? 'Available'
                          : 'Unavailable'
                      : b?.members[p.id]
                        ? show(b.members[p.id])
                        : 'Unassigned'}
                  </div>
                )
              })}
          </div>
          {!readonly && (
            <div className='flex flex-wrap gap-2'>
              {!p.provisional && (
                <Button
                  variant='outline'
                  onClick={() =>
                    p.staff
                      ? open(p)
                      : run(
                          'staff',
                          { ids: [p.id] },
                          'Make ' +
                            p.name +
                            ' a committee member? This removes their group memberships.'
                        )
                  }
                >
                  {p.staff ? 'Edit committee' : 'Add to committee'}
                </Button>
              )}
              {e.config.wheel && e.status === 'open' && (
                <Button
                  variant='ghost'
                  onClick={() =>
                    run(
                      'exclude',
                      { id: p.id, block: !p.blocked },
                      'Change prize eligibility ' + p.name + '?'
                    )
                  }
                >
                  {p.blocked ? 'Allow draws' : 'Block draws'}
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
      {edit !== undefined && (
        <StaffPicker
          {...props}
          person={edit ?? undefined}
          close={() => open(undefined)}
        />
      )}
    </div>
  )
}
