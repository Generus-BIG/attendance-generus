import assert from 'node:assert/strict'
import test from 'node:test'
import { createViteTestServer } from '../../../../scripts/vite-test-server.mjs'

test('clearing a percentage deletes only its metric and leaves an empty month alone', async (t) => {
  const report = { id: 'report-id', month: '2024-11-01' }
  const input = {
    kelompok_id: 'group-id',
    month: '2024-11',
    metric_code: 'ATT_PCT_APR',
    current_value: null,
  }
  const writes = []
  let exists = true
  let allowDelete = false

  const vite = await createViteTestServer()
  t.mock.method(globalThis, 'fetch', async (request, init) => {
    const { pathname, searchParams } = new URL(request)
    const method = init?.method ?? 'GET'
    if (pathname === '/rest/v1/lupg_monthly_reports') {
      assert.equal(method, 'GET')
      assert.equal(searchParams.get('kelompok_id'), 'eq.group-id')
      return Response.json(
        searchParams.get('month') === 'eq.2024-11-01' ? [report] : []
      )
    }

    assert.equal(pathname, '/rest/v1/lupg_metric_reports')
    if (method === 'POST') {
      const payload = JSON.parse(init.body)
      writes.push(method)
      return Response.json({ id: 'metric-id', ...payload })
    }

    assert.equal(searchParams.get('monthly_report_id'), 'eq.report-id')
    assert.equal(searchParams.get('metric_code'), 'eq.ATT_PCT_APR')
    if (method === 'DELETE') {
      writes.push(method)
      const deleted = exists && allowDelete
      if (deleted) exists = false
      return Response.json(deleted ? [{ id: 'metric-id' }] : [])
    }
    assert.equal(method, 'GET')
    return Response.json(exists ? [{ id: 'metric-id' }] : [])
  })

  try {
    const { saveMetricMonth } = await vite.ssrLoadModule(
      '/src/features/lupg/matrix/services.ts'
    )
    assert.equal(await saveMetricMonth({ ...input, month: '2024-10' }), null)
    assert.deepEqual(writes, [])

    await assert.rejects(saveMetricMonth(input), /Periksa akses laporan/)
    assert.equal(exists, true)

    allowDelete = true
    assert.deepEqual(await saveMetricMonth(input), { report, metric: null })
    assert.equal(exists, false)
    assert.deepEqual(await saveMetricMonth(input), { report, metric: null })

    const result = await saveMetricMonth({ ...input, current_value: 0 })
    assert.equal(result.metric.current_value, 0)
    assert.deepEqual(writes, ['DELETE', 'DELETE', 'DELETE', 'POST'])
  } finally {
    await vite.close()
  }
})
