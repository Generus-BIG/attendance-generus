import assert from 'node:assert/strict'
import test from 'node:test'
import { getReviewFindings } from './model.ts'

test('review finds missing Piket and uses the saved quarterly program in November', () => {
  const review = getReviewFindings({
    month: '2026-11',
    report: {
      status: 'submitted',
      mustin_attendance_kk: 0,
      mustin_sensus_kk: 0,
    },
    metrics: new Map([['ATT_PCT_APR', 0]]),
    programs: [{ code: 'GMKM', name: 'GMKM', reporting_style: 'quarterly' }],
    programRowsByMonth: new Map([
      ['2026-10', new Map([['GMKM', { denominator: 0, count_this_month: 0 }]])],
    ]),
    sarprasItems: [],
    sarprasRows: [],
    targetItems: [],
    targetRows: [],
    characterActivities: [],
    characterRows: [],
    hasShodaqoh: true,
    photoCount: 0,
  })

  assert.deepEqual(review.kehadiran.missing, ['ACR', 'AR', 'GPN A', 'GPN B'])
  assert.deepEqual(review.piket.missing, ['ACR', 'APR', 'AR', 'GPN A', 'GPN B'])
  assert.equal(review.program.kind, 'filled')
  assert.equal(review.mustin.kind, 'filled')
  assert.equal(review.dokumentasi.kind, 'info')
  assert.deepEqual(review.sensus, {
    kind: 'info',
    label: 'Snapshot Sensus',
    missing: [],
  })
})
