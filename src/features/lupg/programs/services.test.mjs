import assert from 'node:assert/strict'
import test from 'node:test'
import { createViteTestServer } from '../../../../scripts/vite-test-server.mjs'

test('a review note patches the actual quarterly report and preserves newer numbers', async (t) => {
  const vite = await createViteTestServer()
  const existing = {
    id: 'gmkm',
    monthly_report_id: 'october',
    program_code: 'GMKM',
    denominator: 20,
    count_this_month: 8,
    count_prev_month: 3,
    notes: 'Lama',
    extras: { legacy: 4 },
    updated_at: '2026-12-07T08:00:00Z',
  }
  const writes = []
  t.mock.method(globalThis, 'fetch', async (request, init) => {
    const { pathname, searchParams } = new URL(request)
    if (pathname === '/rest/v1/lupg_monthly_reports') {
      assert.equal(searchParams.get('kelompok_id'), 'eq.big-2')
      assert.equal(searchParams.get('month'), 'eq.2026-10-01')
      return Response.json([{ id: 'october', locked: false }])
    }
    assert.equal(pathname, '/rest/v1/lupg_program_reports')
    if (init.method === 'PATCH') {
      assert.equal(searchParams.get('id'), 'eq.gmkm')
      assert.equal(searchParams.get('updated_at'), 'eq.2026-12-07T08:00:00Z')
      const patch = JSON.parse(init.body)
      writes.push(patch)
      return Response.json({ ...existing, ...patch })
    }
    assert.equal(searchParams.get('monthly_report_id'), 'eq.october')
    assert.equal(searchParams.get('program_code'), 'eq.GMKM')
    return Response.json([existing])
  })

  try {
    const { saveProgramMonthFields } = await vite.ssrLoadModule(
      '/src/features/lupg/programs/services.ts'
    )
    const result = await saveProgramMonthFields({
      kelompok_id: 'big-2',
      month: '2026-10',
      program_code: 'GMKM',
      changes: { notes: ' Koreksi keterangan ' },
    })
    assert.deepEqual(writes, [{ notes: 'Koreksi keterangan' }])
    assert.equal(result.count_this_month, 8)
    assert.equal(result.count_prev_month, 3)
  } finally {
    await vite.close()
  }
})
