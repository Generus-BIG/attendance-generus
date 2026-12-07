import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultParseSearch } from '@tanstack/react-router'
import { createViteTestServer } from '../../../../scripts/vite-test-server.mjs'

test('Program Analytics accepts bookmarked and router-encoded years', async () => {
  const vite = await createViteTestServer()
  try {
    const { Route } = await vite.ssrLoadModule(
      '/src/routes/admin/lupg/programs/index.tsx'
    )
    const validate = (search) =>
      Route.options.validateSearch.parse(defaultParseSearch(search))
    for (const year of ['2025', '%222025%22']) {
      assert.deepEqual(validate(`?year=${year}&tab=kelompok`), {
        year: 2025,
        tab: 'kelompok',
      })
    }
    assert.equal(validate('?year=invalid').year, undefined)
    assert.equal(validate('').year, undefined)
  } finally {
    await vite.close()
  }
})
