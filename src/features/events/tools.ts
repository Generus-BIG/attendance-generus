import type { Timer, Visual, Person, Wheel } from './model'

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
    labels: shuffled.slice(0, 24).map((x) => x.label),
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
