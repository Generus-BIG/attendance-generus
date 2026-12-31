export type Mode = 'fgd' | 'games'
export type Status = 'prep' | 'open' | 'done' | 'archive'
export type Tab =
  | 'overview'
  | 'people'
  | 'fgd'
  | 'games'
  | 'board'
  | 'wheel'
  | 'history'
  | 'settings'
export type Visual = {
  numbers: boolean
  seconds: number
  sound: boolean
  fanfare: boolean
  confetti: boolean
  title: boolean
  prize: boolean
  origin: boolean
  category: boolean
}
export const visualDefaults: Visual = {
  numbers: false,
  seconds: 8,
  sound: true,
  fanfare: true,
  confetti: true,
  title: true,
  prize: true,
  origin: true,
  category: false,
}
export type Config = {
  simultaneous?: boolean
  defaults?: Partial<Record<Mode, Rules>>
  title: string
  start: string
  end: string
  location: string
  description: string
  calendar: string
  forms: string[]
  fgd: boolean
  games: boolean
  wheel: boolean
  policy: 'event' | 'session' | 'repeat'
  visual: Visual
}
export type Summary = {
  id: string
  revision: number
  status: Status
  config: Config
}
export type Person = {
  id: string
  name: string
  category: string | null
  origin: string | null
  gender: string | null
  provisional?: boolean
  here: boolean
  staff: boolean
  blocked: boolean
  division: string
  fgd: boolean
  games: boolean
}
export type Rules = {
  A: number
  G: number
  gender: boolean
  category: boolean
  origin: boolean
  required: boolean
}
export type Material = { caseStudy: string; questions: string }
export type Division = {
  undo?: { person: string }
  materials?: Record<string, Material>
  rules: Rules
  codes: string[]
  members: Record<string, string>
  pics: Record<string, string>
}
export type Board = {
  draft: Division | null
  live: Division | null
  late: 'auto' | 'manual' | 'locked'
  stale: boolean
}
export type Prize = {
  title: string
  count: number
  staff: boolean
  regular: boolean
  gender: string
  categories: string[]
  exclude: string[]
}
export type Round = { id: string; settings: Prize }
export type Draw = {
  id: string
  round_id: string
  slot: number
  person: string
  name: string
  label: string
  origin: string
  category: string
  staff: boolean
  status: 'confirmed' | 'pending' | 'rejected'
  reason: string | null
  operator_id: string
  drawn_at: string
  previous: string | null
}
export type Share = {
  token: string
  kind: 'board' | 'staff' | 'wheel' | 'materials' | 'lookup'
  expires: string
}
export type Wheel = {
  at: string
  now: string
  session: string
  title: string
  labels: string[]
  results:
    | (Pick<Draw, 'name' | 'label' | 'origin' | 'category' | 'status'> & {
        latest: boolean
      })[]
    | null
}
export type Timer =
  | { endsAt: number; remaining?: never }
  | { remaining: number; endsAt?: never }
export type ClockData = { timer: Timer | null; serverTime: number }
export type EventData = Summary &
  ClockData & {
    people: Record<string, Person>
    attendanceEntries?: number | null
    unresolved: number
    boards: Record<Mode, Board>
    eligible: Record<string, Record<string, string | null> | null>
    rounds: Round[]
    draws: Draw[]
    shares: Share[]
    wheel: Wheel | null
  }
export type Row = {
  name: string
  category: string | null
  origin: string | null
  games?: string
  fgd?: string
  gamesPic?: string
  fgdPic?: string
}
export type Screen =
  | { kind: 'lookup'; title: string }
  | {
      kind: 'materials'
      title: string
      codes: string[]
      materials: Record<string, Material>
      revision: number
    }
  | {
      timer: Timer | null
      serverTime: number
      fgd: boolean
      games: boolean
      kind: Exclude<Share['kind'], 'materials' | 'lookup'>
      title: string
      people: Row[]
      visual: Visual
      wheel: Wheel | null
    }
export type Action =
  | 'save'
  | 'status'
  | 'staff'
  | 'removeStaff'
  | 'board'
  | 'share'
  | 'revoke'
  | 'round'
  | 'deletePrize'
  | 'spin'
  | 'retry'
  | 'reroll'
  | 'confirm'
  | 'exclude'
export type Run = (
  action: Action,
  data: object,
  confirmation?: string
) => Promise<boolean>
export type Panel = {
  event: EventData
  run: Run
  readonly: boolean
  saving?: boolean
}
export const statuses = {
  prep: 'Planning',
  open: 'Live',
  done: 'Ended',
  archive: 'Archived',
}
export const modes: Mode[] = ['fgd', 'games']
export const modeNames = { fgd: 'FGD', games: 'Games' }
export const policies = {
  event: 'Once per event',
  session: 'Once per session',
  repeat: 'Allow repeat wins',
}
export { categoryLabels as categories } from '../../lib/generus-categories'
export function pool(mode: Mode, p: Person) {
  if (!p.here || p.staff) return ''
  if (mode === 'games') return 'G'
  if (['APR', 'AR'].includes(p.category ?? '')) return 'A'
  if (['GPN A', 'GPN B'].includes(p.category ?? '')) return 'G'
  return ''
}
export function sortedPeople(event: EventData) {
  return Object.values(event.people).sort((a, b) =>
    a.name.localeCompare(b.name, 'id')
  )
}
export function boardRows(event: EventData): Row[] {
  const f = event.config.fgd ? event.boards.fgd.live : null
  const g = event.config.games ? event.boards.games.live : null
  return sortedPeople(event)
    .filter((p) => p.here && (!p.staff || f?.pics[p.id] || g?.pics[p.id]))
    .map((p) => ({
      ...p,
      fgd: f?.members[p.id],
      games: g?.members[p.id],
      fgdPic: f?.pics[p.id],
      gamesPic: g?.pics[p.id],
    }))
}
export function publicationChanges(live: Division | null, next: Division) {
  let added = 0,
    moved = 0,
    removed = 0,
    changed = 0
  for (const [id, code] of Object.entries(next.members)) {
    if (!live?.members[id]) added++
    else if (live.members[id] !== code) moved++
  }
  for (const id in live?.members) if (!next.members[id]) removed++
  for (const id of new Set([
    ...Object.keys(live?.pics ?? {}),
    ...Object.keys(next.pics),
  ]))
    if (next.pics[id] !== live?.pics[id]) changed++
  return [
    added + ' added',
    moved + ' moved',
    removed + ' removed',
    changed + (changed === 1 ? ' PIC change' : ' PIC changes'),
  ].join(', ')
}
export const labels = {
  overview: 'Overview',
  people: 'People & committee',
  fgd: 'FGD',
  games: 'Games',
  board: 'Live board',
  wheel: 'Prize draw',
  history: 'History',
  settings: 'Settings',
}
export const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]

export function displayCode(mode: Mode, code: string) {
  return mode === 'games' ? 'Games ' + code.slice(1) : code
}
export function sections({ config: c, status }: Summary): Record<Tab, boolean> {
  return {
    overview: true,
    people: true,
    fgd: c.fgd,
    games: c.games,
    board: c.fgd || c.games,
    wheel: c.wheel,
    history: c.wheel,
    settings: status !== 'archive',
  }
}
export function hasGpn(e: EventData) {
  const b = e.boards.fgd
  return (
    e.config.fgd && !!(b.draft ?? b.live)?.codes.some((c) => c.startsWith('G'))
  )
}

export function genderLabel(code: string | null) {
  return code === 'L' ? 'Male' : code === 'P' ? 'Female' : code
}
