import assert from 'node:assert/strict'
import test from 'node:test'
import {
  positionForSlide,
  privatePresentationPositionKey,
  resolveSlidePosition,
} from './position.ts'

test('presentation position is scoped to the signed-in user and deck', () => {
  const desa = privatePresentationPositionKey('user', '2026-11')
  assert.notEqual(desa, privatePresentationPositionKey('user', '2026-12'))
  assert.notEqual(
    desa,
    privatePresentationPositionKey('user', '2026-11', 'group')
  )
  assert.notEqual(desa, privatePresentationPositionKey('other-user', '2026-11'))
  assert.equal(privatePresentationPositionKey(undefined, '2026-11'), undefined)
})

test('a slide stays active by identity when its index moves and falls back when removed', () => {
  const cover = { key: 'cover' }
  const mustin = { key: 'mustin-1' }
  const report = { key: 'report' }
  const saved = positionForSlide(mustin, 2)
  assert.equal(resolveSlidePosition([cover, mustin, report], saved)?.index, 1)
  assert.equal(resolveSlidePosition([cover, report], saved)?.key, 'report')
  assert.equal(resolveSlidePosition([cover, report], undefined)?.key, 'cover')
  assert.equal(resolveSlidePosition([], saved), undefined)
})

test('a photo anchor follows the photo even when the old slide key still exists', () => {
  const first = { key: 'first', photos: [{ id: 'one' }] }
  const second = { key: 'second', photos: [{ id: 'two' }] }
  const saved = { key: 'first', photoId: 'two', index: 0 }
  assert.deepEqual(resolveSlidePosition([first, second], saved), {
    key: 'second',
    index: 1,
    photoId: 'two',
  })
})
