import assert from 'node:assert/strict'
import test from 'node:test'
import { createViteTestServer } from '../../../scripts/vite-test-server.mjs'

const vite = await createViteTestServer()
test.after(() => vite.close())
const { aggregateMonthlyRecap } = await vite.ssrLoadModule(
  '/src/features/dashboard/services/dashboard-recap.service.ts'
)

const census = ['APR', 'AR', 'GPN A', 'GPN B', 'Paud', 'ACR'].map(
  (category, i) => ({ id: String(i), category, group: 'Limo', gender: 'L' })
)
const forms = [
  { id: 'bakmi', categories: ['APR', 'AR', 'GPN A', 'GPN B'] },
  { id: 'other', categories: ['ACR'] },
]
function entry(i, form_id = 'bakmi', day = 1) {
  return {
    form_id,
    participant_id: String(i),
    participant_name: 'Peserta ' + i,
    category_value: census[i].category,
    group_value: 'Limo',
    gender_value: 'L',
    status: 'HADIR',
    timestamp: new Date(2026, 11, day, 12).toISOString(),
  }
}
test('a shared form counts only its census categories even when some have no submissions', () => {
  const recap = aggregateMonthlyRecap(
    [entry(0), entry(2), entry(4), { ...entry(1), status: 'IZIN' }],
    new Date(),
    census,
    { forms: forms.slice(0, 1) }
  )
  assert.equal(recap.totals.totalCensus, 4)
  assert.equal(recap.totals.attendanceRate, 0.5)
  assert.equal(recap.totals.izinRate, 0.25)
  assert.deepEqual(
    recap.byCategory.map((r) => r.category).sort(),
    forms[0].categories.slice().sort()
  )
})
test('each date uses the union of its forms and weights only eligible meetings', () => {
  const recap = aggregateMonthlyRecap(
    [entry(0), entry(5, 'other', 1), entry(5, 'other', 2)],
    new Date(),
    census,
    { forms }
  )
  assert.deepEqual(
    recap.meetings.map((m) => m.eligibleCensus),
    [5, 1]
  )
  assert.equal(recap.totals.attendanceRate, 3 / 6)
  assert.equal(
    recap.byCategory.find((r) => r.category === 'APR').percentage,
    100
  )
  assert.equal(recap.byGroupGender[0].percentage, 50)
  assert.equal(recap.byGender[0].percentage, 50)
})

test('follow-up lists eligible absentees, preserves izin and counts attendance once', () => {
  const roster = census.map((p) => ({ ...p, name: 'Peserta ' + p.id }))
  const records = [
    entry(0),
    entry(0),
    { ...entry(1), status: 'IZIN' },
    { ...entry(2), status: 'IZIN' },
    entry(2),
  ]
  const options = { forms: forms.slice(0, 1) }
  const recap = aggregateMonthlyRecap(records, new Date(), roster, options)
  assert.equal(recap.totals.totalHadir, 2)
  assert.equal(recap.totals.totalIzin, 1)
  assert.equal(recap.participants.length, 4)
  assert.equal(
    recap.participants.find((p) => p.participantId === '1').izinCount,
    1
  )
  assert.deepEqual(
    recap.participants
      .filter((p) => p.totalCount === 0)
      .map((p) => p.participantId),
    ['3']
  )
  assert.equal(
    aggregateMonthlyRecap([], new Date(), roster, options).participants.length,
    0
  )
  assert.equal(
    aggregateMonthlyRecap(records, new Date(), census, options).participants
      .length,
    3
  )
})

test('a late check-in on another date does not mark the entire census Alpa', async () => {
  const { followUpStatus } = await vite.ssrLoadModule(
    '/src/features/dashboard/utils/follow-up-status.ts'
  )
  const roster = Array.from({ length: 225 }, (_, i) => ({
    ...census[0],
    id: String(i),
    name: 'Peserta ' + i,
  }))
  const records = roster.slice(0, 139).map((p, i) => ({
    ...entry(0, 'bakmi', i === 138 ? 2 : 1),
    participant_id: p.id,
    status: i < 20 ? 'IZIN' : 'HADIR',
  }))
  const recap = aggregateMonthlyRecap(records, new Date(), roster, {
    forms: forms.slice(0, 1),
  })
  const statuses = recap.participants.map(followUpStatus)
  assert.equal(statuses.filter((s) => s === 'Alpa').length, 86)
  assert.equal(statuses.filter((s) => s === 'Izin').length, 20)
  assert.equal(statuses.filter((s) => !s).length, 119)
})

test('shared follow-up renders only Izin and Alpa while the internal table retains all participants', async () => {
  const { createElement } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { FollowUpTable } = await vite.ssrLoadModule(
    '/src/features/dashboard/components/follow-up-table.tsx'
  )
  const roster = census.map((p) => ({ ...p, name: 'Peserta ' + p.id }))
  const recap = aggregateMonthlyRecap(
    [
      entry(0),
      {
        ...entry(1),
        status: 'IZIN',
        permission_reason: 'Kerja',
        permission_description: 'Shift malam',
      },
    ],
    new Date(),
    roster,
    { forms: forms.slice(0, 1) }
  )
  const render = (shared) =>
    renderToStaticMarkup(
      createElement(FollowUpTable, { shared, recap, month: new Date() })
    )
  const html = render(true)
  assert.doesNotMatch(html, /Peserta 0/)
  assert.doesNotMatch(html, /Peserta 1(?:(?!<\/td>)[\s\S])*Shift malam/)
  assert.match(html, />Izin<(?:(?!<\/td>)[\s\S])*Kerja · Shift malam/)
  assert.doesNotMatch(render(false), /Shift malam/)
  assert.match(html, /Peserta 2/)
  assert.match(html, />Alpa</)
  assert.match(html, />Izin</)
  assert.match(html, /Status/)
  assert.match(html, /Kelompok/)
  assert.match(render(false), /Peserta 0/)
})

test('fixed event KPIs and donut count one census across midnight and ignore duplicates', async () => {
  const { withEventDates } = await vite.ssrLoadModule(
    '/src/features/public-dashboard/services.ts'
  )
  const roster = Array.from({ length: 224 }, (_, i) => ({
    ...census[0],
    id: String(i),
    name: 'P' + i,
  }))
  const records = roster
    .slice(0, 139)
    .map((p, i) => ({
      ...entry(0),
      participant_id: p.id,
      status: i < 20 ? 'IZIN' : 'HADIR',
      timestamp: i === 138 ? '2027-01-01T00:00:00Z' : '2026-12-31T16:00:00Z',
    }))
  records.push({ ...records[20], status: 'IZIN' }, records[21])
  const dated = withEventDates(records)
  assert.equal(dated[138].timestamp, records[138].timestamp)
  const options = { forms: forms.slice(0, 1) }
  const recap = aggregateMonthlyRecap(dated, new Date(), roster, options)
  assert.equal(recap.totals.totalMeetings, 1)
  assert.equal(recap.meetings[0].date, '2026-12-31')
  assert.equal(recap.totals.attendanceRate, 119 / 224)
  assert.equal(recap.totals.izinRate, 20 / 224)
  assert.equal(recap.byAbsenceReason.find((r) => r.reason === 'Alpa').count, 85)
  assert.equal(
    recap.byAbsenceReason.reduce((n, r) => n + r.count, 0),
    224
  )
  assert.equal(
    aggregateMonthlyRecap(records, new Date(), roster, options).totals
      .totalMeetings,
    2
  )
})
