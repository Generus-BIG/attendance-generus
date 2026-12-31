import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getSidebarData,
  getWorkspaceDefaultPath,
} from '../../components/layout/data/sidebar-data.ts'
import { ROLES, ROUTE_ACCESS } from '../../lib/rbac.ts'
import { boardRows, displayCode, pool, publicationChanges } from './model.ts'

test('Events is a third workspace for admins and stale cookies cannot redirect other roles there', () => {
  for (const role of ROLES) {
    const admin = ['admin', 'super_admin'].includes(role)
    const { teams, navGroups } = getSidebarData(role, null, {}, 'events')
    assert.equal(
      teams.some((t) => t.key === 'events'),
      admin
    )
    assert.equal(
      getWorkspaceDefaultPath('events', role),
      admin
        ? '/admin/events'
        : role === 'mt'
          ? '/admin/lupg/phq/summary'
          : '/admin/dashboard'
    )
    assert.equal(ROUTE_ACCESS['/admin/events'].includes(role), admin)
    assert.equal(
      navGroups.some((g) => g.items.some((i) => i.url === '/admin/events')),
      admin
    )
  }
})

test('committee, presence and unknown category are independent grouping constraints', () => {
  const p = { here: true, staff: false, category: 'APR' }
  for (const [category, expected] of [
    ['APR', 'A'],
    ['AR', 'A'],
    ['GPN A', 'G'],
    ['GPN B', 'G'],
    [null, ''],
  ]) {
    assert.equal(pool('fgd', { ...p, category }), expected)
    assert.equal(pool('games', { ...p, category }), 'G')
  }
  for (const m of ['fgd', 'games']) {
    assert.equal(pool(m, { ...p, staff: true }), '')
    assert.equal(pool(m, { ...p, here: false }), '')
  }
})
test('lookup shows live assignments and PIC duty while a replacement is being reviewed', () => {
  const live = { members: { a: 'A01', b: 'A02' }, pics: { c: 'A01' } }
  const draft = { members: { a: 'A02', d: 'A01' }, pics: { c: 'A02' } }
  const rows = boardRows({
    config: { fgd: true, games: true },
    boards: { fgd: { live, draft }, games: { live: null } },
    people: {
      a: { id: 'a', name: 'Ahmad', here: true },
      c: { id: 'c', name: 'Citra', staff: true, here: true },
      d: { id: 'd', name: 'Dwi', here: false },
    },
  })
  assert.deepEqual(
    rows.map((r) => [r.name, r.fgd, r.fgdPic, r.games]),
    [
      ['Ahmad', 'A01', undefined, undefined],
      ['Citra', undefined, 'A01', undefined],
    ]
  )
  assert.equal(
    publicationChanges(live, draft),
    '1 added, 1 moved, 1 removed, 1 PIC change'
  )
})

test('FGD and Games keep distinct labels even with the same internal code', () => {
  assert.equal(displayCode('fgd', 'G01'), 'G01')
  assert.equal(displayCode('fgd', 'A02'), 'A02')
  assert.equal(displayCode('games', 'G01'), 'Games 01')
})

test('rehearsal draws without replacement and keeps numbered previews anonymous', async () => {
  const { previewDraw, remainingSeconds } = await import('./tools.ts')
  const people = [{ name: 'Ada' }, { name: 'Bob' }, { name: 'Cat' }]
  const result = previewDraw(people, 2, { numbers: true }, 'Test')
  assert.equal(new Set(result.results.map((r) => r.label)).size, 2)
  assert.ok(!JSON.stringify(result).includes('Ada'))
  assert.equal(people.length, 3)
  assert.equal(remainingSeconds({ endsAt: 12000 }, 9001), 3)
  assert.equal(remainingSeconds({ endsAt: 12000 }, 50000), 0)
  assert.equal(remainingSeconds({ remaining: 25 }, 50000), 25)
})

test('FGD presentations use occupied published groups once across both pools', async () => {
  const { presentationGroups } = await import('./tools.ts')
  const live = {
    codes: ['A01', 'A02', 'G01', 'G02', 'G03'],
    members: { a: 'A01', b: 'A01', c: 'G01', d: 'G02', staff: 'G03' },
  }
  const event = {
    boards: { fgd: { draft: { codes: ['A99'], members: { a: 'A99' } }, live } },
    people: {
      a: { here: true },
      b: { here: true },
      c: { here: true },
      d: { here: false },
      staff: { here: true, staff: true },
    },
  }
  assert.deepEqual(presentationGroups(event, '', []), ['A01', 'G01'])
  assert.deepEqual(presentationGroups(event, 'A', []), ['A01'])
  assert.deepEqual(presentationGroups(event, 'G', ['A01']), ['G01'])
  assert.deepEqual(presentationGroups(event, '', ['A01', 'G01']), [])
  event.boards.fgd.live = null
  assert.deepEqual(presentationGroups(event, '', []), ['A99'])
  event.boards.fgd.draft = live
  assert.deepEqual(presentationGroups(event, 'G', []), ['G01'])
  assert.deepEqual(presentationGroups(event, 'G', ['G01']), [])
  event.boards.fgd.draft = null
  assert.deepEqual(presentationGroups(event, '', []), [])
})

test('admin prize categories follow slots, skip rerolls and preserve anonymous results', async () => {
  const { adminResults, previewDraw } = await import('./tools.ts')
  const draws = [
    { slot: 2, label: 'B', category: 'APR' },
    { slot: 1, label: 'A', category: 'AR', status: 'rejected' },
    { slot: 1, label: 'A', category: 'GPN A' },
  ]
  const wheel = { results: [{ label: 'A' }, { label: 'B' }] }
  assert.deepEqual(
    adminResults(wheel, draws, false).results.map((x) => x.category),
    ['GPN A', 'APR']
  )
  assert.equal(adminResults(wheel, draws, true), wheel)
  assert.equal(wheel.results[0].category, undefined)
  const people = [{ name: 'Test', category: 'APR' }]
  assert.equal(
    previewDraw(people, 1, { category: true }, 'Test').results[0].category,
    'APR'
  )
  assert.equal(
    previewDraw(people, 1, { category: true, numbers: true }, 'Test').results[0]
      .category,
    ''
  )
})

test('practice wheel keeps one segment per candidate including duplicate names', async () => {
  const { previewDraw } = await import('./tools.ts')
  const people = Array.from({ length: 150 }, (_, i) => ({
    name: 'Person ' + (i % 75),
  }))
  const draw = previewDraw(people, 3, {}, 'Test')
  assert.deepEqual(draw.labels, people.map((p) => p.name))
  assert.equal(draw.results.length, 3)
  const tickets = previewDraw(people, 3, { numbers: true }, 'Test')
  assert.equal(new Set(tickets.labels).size, people.length)
})
