import { lazy, Suspense, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  Copy,
  ChevronRight,
  Plus,
  CalendarDays,
  Search as SearchIcon,
  Share2,
  ArrowUpRight,
  Gift,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { BoardView, Sharing } from './board'
import { ConfigForm, Settings } from './config'
import { Hint, Modal, Sync } from './controls'
import { Grouping } from './grouping'
import {
  type Panel,
  type Tab,
  type Action,
  type Run,
  type EventData,
  type Summary,
  sections,
  hasGpn,
  labels,
  statuses,
  boardRows,
  modes,
  pool,
  modeNames,
} from './model'
import { People } from './people'
import { apply, copyEvent, listEvents, readEvent } from './service'
import { Countdown } from './timer'

const PrizePage = lazy(() => import('./prizes'))
const route = '/admin/events'
type Props = { event?: string; tab?: Tab; filter?: string }
export function EventsPage(props: Props) {
  const user = useAuthStore((s) => s.auth.user?.id)
  if (!user) return null
  return (
    <>
      <Header fixed>
        <span className='font-semibold'>Events</span>
        <div className='ms-auto flex items-center gap-3'>
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>
      <Main className='min-w-0 space-y-6 max-sm:[&_button:not([role=checkbox])]:min-h-11 max-sm:[&_input]:min-h-11'>
        {props.event ? (
          <Detail
            key={user + props.event}
            id={props.event}
            user={user}
            tab={props.tab ?? 'overview'}
            filter={props.filter}
          />
        ) : (
          <List user={user} />
        )}
      </Main>
    </>
  )
}
function List({ user }: { user: string }) {
  const [q, set] = useState('')
  const [adding, show] = useState(false)
  const [template, duplicate] = useState<Summary>()
  const nav = useNavigate()
  const client = useQueryClient()
  const list = useQuery({
    queryKey: ['events', user, 'list'],
    queryFn: listEvents,
    staleTime: 0,
  })
  const create = useMutation({
    mutationFn: ({
      config,
      request,
      prizes,
      staff,
    }: {
      config: object
      request: string
      prizes?: boolean
      staff?: boolean
    }) =>
      template
        ? copyEvent(template.id, config, request, !!prizes, !!staff)
        : apply(undefined, 'save', config, request),
    onSuccess: async (id) => {
      await client.invalidateQueries({ queryKey: ['events', user] })
      await nav({ to: route, search: { event: id } })
    },
  })
  const events = list.data?.filter((e) =>
    e.config.title.toLowerCase().includes(q.toLowerCase())
  )
  return (
    <>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h1 className='text-2xl font-semibold tracking-tight'>Event list</h1>
        <Button onClick={() => show(true)}>
          <Plus />
          Create event
        </Button>
      </div>
      {!!list.data?.length && (
        <Input
          className='max-w-sm'
          aria-label='Search events'
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder='Search by name'
        />
      )}
      {list.error ? (
        <Hint>{list.error.message}</Hint>
      ) : !events ? (
        <Hint>Loading events…</Hint>
      ) : !events.length ? (
        <div className='flex flex-col items-center gap-2 rounded-lg border py-16 text-center'>
          <CalendarDays className='mb-3 size-8 text-muted-foreground' />
          <h2 className='font-medium'>
            {q ? 'Event not found' : 'No events yet'}
          </h2>
          <Hint>
            {q
              ? 'Try another name.'
              : 'Create an event and connect attendance forms to start grouping.'}
          </Hint>
        </div>
      ) : (
        <div className='divide-y border-y'>
          {events.map(({ config: c, id, status }) => (
            <div key={id} className='flex items-center gap-2'>
              <Link
                to={route}
                search={{ event: id }}
                className='flex min-w-0 flex-1 items-center gap-3 py-5 hover:bg-muted/50 sm:px-4'
              >
                <div className='min-w-0 flex-1'>
                  <h2 className='text-lg font-semibold break-words'>
                    {c.title}
                  </h2>
                  <Hint>
                    {c.start.replace('T', ' ')} WIB{' '}
                    {c.location && ' · ' + c.location}
                  </Hint>
                </div>
                <Badge variant={status === 'open' ? 'default' : 'secondary'}>
                  {statuses[status]}
                </Badge>
                <ChevronRight size={16} />
              </Link>
              <Button
                size='icon'
                variant='ghost'
                title='Duplicate event'
                aria-label={'Duplicate ' + c.title}
                onClick={() => {
                  duplicate(events.find((v) => v.id === id))
                  show(true)
                }}
              >
                <Copy />
              </Button>
            </div>
          ))}
        </div>
      )}
      {adding && (
        <Modal
          title={template ? 'Duplicate event' : 'Create event'}
          desc='Select one or more forms from Absensi Generus.'
          close={() => {
            show(false)
            duplicate(undefined)
          }}
        >
          <ConfigForm
            template={template}
            save={async (config, prizes, staff) => {
              try {
                await create.mutateAsync({
                  config,
                  prizes,
                  staff,
                  request: crypto.randomUUID(),
                })
                return true
              } catch {
                return false
              }
            }}
          />
        </Modal>
      )}
    </>
  )
}

function Detail({
  id,
  user,
  tab,
  filter,
}: {
  id: string
  user: string
  tab: Tab
  filter?: string
}) {
  const key = ['events', user, id]
  const query = useQuery({
    queryKey: key,
    queryFn: () => readEvent(id),
    refetchInterval: (q) => (q.state.data?.status === 'open' ? 3000 : 8000),
    staleTime: 0,
    retry: false,
  })
  const e = query.data
  const [share, show] = useState(false)
  const [confirm, ask] = useState<{
    message: string
    respond: (ok: boolean) => void
  }>()
  const lock = useRef(false)
  const mutation = useMutation({
    mutationFn: ({
      action,
      data,
      request,
      version,
    }: {
      action: Action
      data: object
      request: string
      version: EventData
    }) => apply(version, action, data, request),
    retry: (count, error) => count < 1 && /fetch|network/i.test(error.message),
    onSettled: async () => {
      await query.refetch()
    },
  })
  const run: Run = async (action, data, message) => {
    if (!e || lock.current || query.isError) return false
    lock.current = true
    try {
      if (
        message &&
        !(await new Promise<boolean>((respond) => ask({ message, respond })))
      )
        return false
      await mutation.mutateAsync({
        action,
        data,
        request: crypto.randomUUID(),
        version: e,
      })
      if (!['spin', 'reroll', 'retry'].includes(action))
        toast.success('Changes saved')
      return true
    } catch {
      return false
    } finally {
      lock.current = false
    }
  }
  function answer(ok: boolean) {
    confirm?.respond(ok)
    ask(undefined)
  }
  const back = (
    <Link
      to={route}
      search={{}}
      className='inline-flex items-center gap-2 text-sm text-muted-foreground'
    >
      <ArrowLeft size={15} />
      Event list
    </Link>
  )
  if (!e)
    return (
      <>
        {back}
        <Hint>{query.error?.message ?? 'Loading events…'}</Hint>
      </>
    )
  const c = e.config
  const panel: Panel = {
    saving: mutation.isPending,
    event: e,
    run,
    readonly: e.status === 'done' || e.status === 'archive' || query.isError,
  }
  const visible = sections(e)
  const active = visible[tab] ? tab : 'overview'
  return (
    <>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-1'>
          {back}
          <ChevronRight className='size-4 text-muted-foreground' />
          <span className='text-sm font-medium'>{labels[active]}</span>
        </div>
        <Sync error={query.isError} at={query.dataUpdatedAt} />
      </div>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='min-w-0'>
          <div className='flex flex-wrap items-center gap-3'>
            <h1 className='text-2xl font-semibold tracking-tight break-words'>
              {c.title}
            </h1>
            <Badge variant='secondary'>{statuses[e.status]}</Badge>
          </div>
          <Hint>
            {c.start.replace('T', ' ')} – {c.end.replace('T', ' ')} WIB{' '}
            {c.location && ' · ' + c.location}
          </Hint>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          {e.status === 'prep' && (
            <Button
              onClick={() =>
                run(
                  'status',
                  { status: 'open' },
                  'Start the event and enable publishing and prize draws?'
                )
              }
            >
              Start event
            </Button>
          )}
          {(e.status === 'open' || (e.status === 'prep' && hasGpn(e))) && (
            <Button variant='outline' onClick={() => show(true)}>
              <Share2 />
              {e.status === 'prep' ? 'Share GPN materials' : 'Share'}
            </Button>
          )}
        </div>
      </div>

      <div key={active + filter} aria-busy={mutation.isPending}>
        {active === 'overview' && <Overview {...panel} />}
        {active === 'settings' && <Settings {...panel} />}
        {active === 'people' && <People {...panel} filter={filter} />}
        {(active === 'fgd' || active === 'games') && (
          <Grouping {...panel} mode={active} />
        )}
        {active === 'board' && (
          <div className='space-y-4'>
            <Countdown data={e} />
            <BoardView rows={boardRows(e)} fgd={c.fgd} games={c.games} />
          </div>
        )}
        {(active === 'wheel' || active === 'history') && (
          <Suspense fallback={<Hint>Loading prize draw…</Hint>}>
            <PrizePage {...panel} history={active === 'history'} />
          </Suspense>
        )}
      </div>
      {share && (
        <Modal
          title='Share'
          desc='GPN materials are available before the event. All links expire when the event ends.'
          close={() => show(false)}
        >
          <Sharing {...panel} />
        </Modal>
      )}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open) answer(false)
        }}
        title='Confirm changes'
        desc={confirm?.message ?? ''}
        handleConfirm={() => answer(true)}
        cancelBtnText='Cancel'
        confirmText='Continue'
      />
    </>
  )
}
function Overview({ event: e }: Panel) {
  const [q, set] = useState('')
  const people = Object.values(e.people).filter((p) => p.here)
  const rows = boardRows(e).filter((p) =>
    p.name.toLowerCase().includes(q.trim().toLowerCase())
  )
  const provisional = people.filter((p) => p.provisional).length
  const attendees = people.filter((p) => !p.staff)
  const committee = people.length - attendees.length
  const breakdown = new Map<string, number>()
  for (const p of attendees) {
    const name = p.category || 'Other'
    breakdown.set(name, (breakdown.get(name) ?? 0) + 1)
  }
  const groups = [...breakdown].sort(([a], [b]) => a.localeCompare(b))
  const pending = e.draws.filter((d) => d.status === 'pending').length
  const confirmed = e.draws.filter((d) => d.status === 'confirmed').length
  const total = e.rounds.reduce((sum, r) => sum + Number(r.settings.count), 0)
  const enabled = modes.filter((m) => e.config[m])
  const numbers = [
    ['Checked in', people.length, 'here'],
    ['Participants', attendees.length, 'regular'],
    ['Committee', committee, 'staffHere'],
  ] as const
  return (
    <div className='space-y-7'>
      <section
        aria-label='Attendance'
        className='rounded-xl border bg-muted/25 px-4 py-5 sm:px-6'
      >
        <div className='grid gap-6 @4xl/content:grid-cols-[1.3fr_1fr] @4xl/content:items-center'>
          <div className='grid grid-cols-3 divide-x'>
            {numbers.map(([label, n, filter]) => (
              <Link
                className='group px-2 first:ps-0 sm:px-5'
                key={filter}
                to={route}
                search={{ event: e.id, tab: 'people', filter }}
              >
                <span className='flex items-center gap-1 text-xs text-muted-foreground group-hover:text-foreground sm:text-sm'>
                  {label}
                  <ArrowUpRight className='hidden size-3.5 sm:block' />
                </span>
                <strong className='mt-2 block text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl'>
                  {n}
                </strong>
              </Link>
            ))}
          </div>
          {groups.length > 0 ? (
            <div>
              <h2 className='text-sm font-medium'>Participants by category</h2>
              <div
                aria-hidden
                className='my-3 flex h-2.5 gap-px overflow-hidden rounded-sm'
              >
                {groups.map(([cat, n], i) => (
                  <div
                    key={cat}
                    style={{
                      flex: n,
                      backgroundColor: 'var(--chart-' + ((i % 5) + 1) + ')',
                    }}
                  />
                ))}
              </div>
              <div className='flex flex-wrap gap-x-4 gap-y-1 text-xs'>
                {groups.map(([cat, n], i) => (
                  <span key={cat} className='flex items-center gap-1.5'>
                    <span
                      className='size-2 rounded-sm'
                      style={{
                        backgroundColor: 'var(--chart-' + ((i % 5) + 1) + ')',
                      }}
                    />
                    {cat} <b>{n}</b>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <Hint>Check-ins from linked forms will appear here.</Hint>
          )}
        </div>
        {e.attendanceEntries != null && (
          <div className='mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t pt-3 text-sm text-muted-foreground'>
            <span>
              {e.attendanceEntries} present entries across linked forms
            </span>
            <span>{people.length} unique check-ins</span>
            {provisional > 0 && (
              <Link
                className='text-foreground underline underline-offset-4'
                to={route}
                search={{ event: e.id, tab: 'people', filter: 'provisional' }}
              >
                Includes {provisional} pending approval
              </Link>
            )}
          </div>
        )}
      </section>
      {e.timer && <Countdown data={e} />}
      <div className='grid gap-8 @3xl/content:grid-cols-[1.15fr_1fr]'>
        <div className='min-w-0 space-y-7'>
          {!!enabled.length && (
            <section>
              <h2 className='text-lg font-semibold'>Group assignments</h2>
              <div className='divide-y'>
                {enabled.map((m) => {
                  const b = e.boards[m]
                  const doc = b.draft ?? b.live
                  const eligible = attendees.filter((p) => pool(m, p))
                  const assigned = eligible.filter(
                    (p) => doc?.members[p.id]
                  ).length
                  const staffed = new Set(
                    Object.entries(doc?.pics ?? {})
                      .filter(([id]) => e.people[id]?.here)
                      .map(([, c]) => c)
                  )
                  const n = doc?.codes.length ?? 0
                  return (
                    <Link
                      className='group block space-y-2 py-4'
                      key={m}
                      to={route}
                      search={{ event: e.id, tab: m }}
                    >
                      <div className='flex flex-wrap items-center gap-2'>
                        <strong>{modeNames[m]}</strong>
                        <span className='text-xs text-muted-foreground'>
                          {b.draft
                            ? b.stale
                              ? 'Draft needs refresh'
                              : 'Draft'
                            : b.live
                              ? 'Published'
                              : 'Not started'}
                        </span>
                        <span className='ms-auto text-sm tabular-nums'>
                          {assigned} / {eligible.length} assigned
                        </span>
                        <ChevronRight className='size-4 text-muted-foreground group-hover:text-foreground' />
                      </div>
                      <div className='h-1.5 overflow-hidden rounded-full bg-muted'>
                        <div
                          className='h-full rounded-full bg-primary'
                          style={{
                            width:
                              (100 * assigned) / Math.max(eligible.length, 1) +
                              '%',
                          }}
                        />
                      </div>
                      <div className='text-sm text-muted-foreground'>
                        {n
                          ? n +
                            (n === 1 ? ' group · ' : ' groups · ') +
                            (n === staffed.size
                              ? 'All PICs checked in'
                              : n - staffed.size + ' without a checked-in PIC')
                          : 'Set up groups'}
                        {assigned < eligible.length
                          ? ' · ' + (eligible.length - assigned) + ' waiting'
                          : ''}
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}
          {e.config.wheel && (
            <section className='border-t pt-5'>
              <Link
                className='flex items-center gap-2'
                to={route}
                search={{ event: e.id, tab: 'wheel' }}
              >
                <Gift className='size-5' />
                <h2 className='text-lg font-semibold'>Prize draw</h2>
                <ChevronRight className='ms-auto size-4' />
              </Link>
              <Hint>
                {total
                  ? confirmed +
                    ' of ' +
                    total +
                    (total === 1
                      ? ' winner confirmed across '
                      : ' winners confirmed across ') +
                    e.rounds.length +
                    (e.rounds.length === 1 ? ' prize' : ' prizes')
                  : 'No prizes yet'}
              </Hint>
              {pending > 0 && (
                <Button variant='outline' asChild>
                  <Link to={route} search={{ event: e.id, tab: 'wheel' }}>
                    Review {pending} pending{' '}
                    {pending === 1 ? 'winner' : 'winners'}
                  </Link>
                </Button>
              )}
            </section>
          )}
        </div>
        <div className='min-w-0'>
          <section>
            <h2 className='mb-3 text-lg font-semibold'>Find an assignment</h2>
            <div className='relative'>
              <SearchIcon className='absolute start-3 top-3.5 size-4 text-muted-foreground' />
              <Input
                type='search'
                aria-label='Participant name'
                placeholder='Search participants or PICs'
                className='h-11 ps-10'
                value={q}
                onChange={(x) => set(x.target.value)}
              />
            </div>
            {q.trim() ? (
              rows.length ? (
                rows.slice(0, 15).map((p, i) => (
                  <div className='border-b py-4' key={i}>
                    <b>{p.name}</b> · {p.category} · {p.origin}
                    <div className='mt-3 flex gap-8'>
                      {modes
                        .filter((m) => e.config[m])
                        .map((m) => {
                          const pic = p[m === 'fgd' ? 'fgdPic' : 'gamesPic']
                          const group = pic || p[m]
                          return (
                            <div key={m}>
                              <span className='text-sm text-muted-foreground'>
                                {pic ? 'PIC ' : ''}
                                {modeNames[m]}
                              </span>
                              <div className='text-2xl font-semibold'>
                                {group
                                  ? m === 'games'
                                    ? group.slice(1)
                                    : group
                                  : 'Unassigned'}
                              </div>
                              {group && !pic && (
                                <Hint>
                                  PIC{' '}
                                  {Object.entries(e.boards[m].live?.pics ?? {})
                                    .filter(([, c]) => c === group)
                                    .map(([id]) => e.people[id]?.name)
                                    .join(', ') || 'unassigned'}
                                </Hint>
                              )}
                            </div>
                          )
                        })}
                    </div>
                  </div>
                ))
              ) : (
                <Hint>Name not found in attendance.</Hint>
              )
            ) : (
              <Hint>Only published groups appear here.</Hint>
            )}
            {e.unresolved > 0 && (
              <Link to='/admin/approvals' className='text-sm underline'>
                {e.unresolved} attendance entries without a confirmed census
                match
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
