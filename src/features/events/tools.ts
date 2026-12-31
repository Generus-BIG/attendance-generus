import type { Timer, Visual, Person, Wheel, EventData, Draw } from './model'

export function remainingSeconds(timer: Timer, now: number) {
  return timer.remaining ?? Math.max(0, Math.ceil((timer.endsAt - now) / 1000))
}

export function previewDraw(
  people: Person[],
  count: number,
  visual: Visual,
  title: string
): Wheel {
  const shuffled = people.map((p, i) => ({
    p,
    label: visual.numbers ? String(i + 1).padStart(3, '0') : p.name,
  }))
  const labels = shuffled.map((x) => x.label)
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  const at = new Date().toISOString()
  return {
    title,
    session: 'Rehearsal',
    at,
    now: at,
    labels,
    results: shuffled.slice(0, count).map(({ p, label }) => ({
      name: label,
      label,
      category: !visual.numbers && visual.category ? (p.category ?? '') : '',
      origin: !visual.numbers && visual.origin ? (p.origin ?? '') : '',
      status: 'pending',
      latest: true,
    })),
  }
}

export function presentationGroups(
  event: EventData,
  scope: string,
  selected: string[]
) {
  const groups = event.boards.fgd.live ?? event.boards.fgd.draft
  if (!groups) return []
  const occupied = new Set<string>()
  for (const [id, code] of Object.entries(groups.members)) {
    const person = event.people[id]
    if (person?.here && !person.staff) occupied.add(code)
  }
  const drawn = new Set(selected)
  return groups.codes.filter(
    (code) => code.startsWith(scope) && occupied.has(code) && !drawn.has(code)
  )
}

export const wheelColors = [
  '#164E63',
  '#115E59',
  '#1E40AF',
  '#3730A3',
  '#6B21A8',
  '#9D174D',
  '#92400E',
  '#9F1239',
]

// The admin wheel can show category snapshots without widening the public payload.
// event_ops.wheel returns non-rejected results in slot order.
export function adminResults(
  wheel: Wheel | null,
  attempts: Draw[],
  numbers: boolean
) {
  if (!wheel?.results || numbers) return wheel
  const active = attempts
    .filter((d) => d.status !== 'rejected')
    .sort((a, b) => a.slot - b.slot)
  return {
    ...wheel,
    results: wheel.results.map((result, index) => {
      const draw = active[index]
      return draw && draw.label === result.label
        ? { ...result, category: draw.category }
        : result
    }),
  }
}
