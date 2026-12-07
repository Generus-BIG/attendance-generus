import assert from 'node:assert/strict'
import test from 'node:test'
import { createReviewAutosave } from './autosave.ts'

test('a cleared percentage follows an in-flight zero for the same review cell', async () => {
  const saves = createReviewAutosave()
  const scope = 'big-1:2026-11:ATT_PCT_APR'
  const writes = []
  let finish
  saves.edit(scope, ['0'], () => {
    writes.push(0)
    return new Promise((resolve) => {
      finish = resolve
    })
  })
  const first = saves.flush(scope)
  saves.edit(scope, [''], async () => {
    writes.push(null)
  })
  await saves.flush(scope)

  assert.deepEqual(writes, [0])
  finish()
  await first
  assert.deepEqual(writes, [0, null])
  assert.equal(saves.getSnapshot().get(scope).status, 'saved')
})

test('failure keeps a draft for explicit retry while another group can save', async () => {
  const saves = createReviewAutosave()
  const a = 'big-1:2026-11:ATT_PCT_APR'
  const b = 'big-2:2026-11:ATT_PCT_APR'
  let attempts = 0
  saves.edit(a, ['72'], async () => {
    if (++attempts === 1) throw new Error('Offline')
  })
  saves.edit(b, ['10'], async () => {})
  await Promise.all([saves.flush(a), saves.flush(b)])
  assert.equal(saves.getSnapshot().get(b).status, 'saved')
  assert.deepEqual(saves.getSnapshot().get(a).values, ['72'])
  assert.equal(saves.getSnapshot().get(a).status, 'error')
  await saves.retry(a)
  assert.equal(saves.getSnapshot().get(a).status, 'saved')
})

test('queued edits send only the fields still dirty after an earlier write', async () => {
  const saves = createReviewAutosave()
  const scope = 'big-2:2026-10:program:GMKM'
  const writes = []
  let finish
  saves.edit(
    scope,
    ['19', '11', ''],
    (dirty) => {
      writes.push(dirty)
      return new Promise((resolve) => {
        finish = resolve
      })
    },
    { changed: [1] }
  )
  const first = saves.flush(scope)
  saves.edit(
    scope,
    ['19', '11', 'Catatan baru'],
    async (dirty) => {
      writes.push(dirty)
    },
    { changed: [1, 2] }
  )
  await saves.flush(scope)
  finish()
  await first
  assert.deepEqual(writes, [[1], [2]])
})
