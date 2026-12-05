import { createServer } from 'vite'
import assert from 'node:assert/strict'
import test from 'node:test'

test('report programs retain inactive GMSU and exclude other inactive definitions', async () => {
  const vite = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  })
  try {
    const { selectReportPrograms } = await vite.ssrLoadModule(
      '/src/features/lupg/monthly-reports/sections/program-tracker-section.tsx'
    )
    const programs = [
      { code: 'CUSTOM', active: true },
      { code: 'SHOLAT_ACR', active: false },
      { code: 'GMKM', active: true },
      { code: 'GOMA', active: false },
      { code: 'PHQ', active: true },
    ]

    assert.deepEqual(
      selectReportPrograms(programs).map((program) => program.code),
      ['PHQ', 'GMKM', 'SHOLAT_ACR', 'CUSTOM']
    )
  } finally {
    await vite.close()
  }
})

test('monthly Turba accumulates saved counts against the latest Sensus within the year', async () => {
  const vite = await createServer({
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  })
  try {
    const { programSummary } = await vite.ssrLoadModule(
      '/src/features/lupg/monthly-reports/utils/program-summary.ts'
    )
    const rows = [
      ['2025-12', 14, 40],
      ['2026-01', 0, 0],
      ['2026-02', 4, 40],
      ['2026-04', 0, 0],
      ['2026-05', 6, 50],
      ['2026-12', 45, 50],
    ]
    const reportByMonthKey = new Map(
      rows.map(([monthKey]) => [monthKey, { id: monthKey }])
    )
    const programRowByReportId = new Map(
      rows.map(([monthKey, count, denominator]) => [
        monthKey,
        { count_this_month: count, denominator },
      ])
    )
    const summary = (currentMonthKey, code = 'TURBA_GPN') =>
      programSummary({
        program: { code, reporting_style: 'monthly' },
        currentMonthKey,
        reportByMonthKey,
        programRowByReportId,
      })

    assert.deepEqual(summary('2026-01'), {
      currentPct: null,
      prevPct: null,
      countCurrent: 0,
      denomCurrent: null,
    })
    assert.deepEqual(summary('2026-03'), {
      currentPct: 10,
      prevPct: 10,
      countCurrent: 4,
      denomCurrent: 40,
    })
    assert.equal(summary('2026-04').currentPct, 10)
    assert.deepEqual(summary('2026-05'), {
      currentPct: 20,
      prevPct: 10,
      countCurrent: 10,
      denomCurrent: 50,
    })
    assert.equal(summary('2026-12').currentPct, 110)
    assert.equal(summary('2026-05', 'GOMA').currentPct, 12)
  } finally {
    await vite.close()
  }
})
