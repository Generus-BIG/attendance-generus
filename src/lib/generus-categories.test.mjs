import assert from 'node:assert/strict'
import test from 'node:test'
import { CATEGORY_CODES } from '../features/lupg/constants.ts'
import {
  kategoriOptions,
  categoryLabel,
  categoryRank,
  lupgCategoryCode,
} from './generus-categories.ts'

test('Generus names and order agree across form codes, participant labels and LUPG', () => {
  const labels = ['Paud', 'ACR', 'APR', 'AR', 'GPN A', 'GPN B']
  assert.deepEqual(
    kategoriOptions.map((o) => o.value),
    ['Paud', 'ACR', 'APR', 'AR', 'A', 'B']
  )
  assert.deepEqual(
    kategoriOptions.map((o) => o.label),
    labels
  )
  assert.deepEqual(labels.map(lupgCategoryCode), CATEGORY_CODES.slice(0, 6))
  assert.deepEqual(CATEGORY_CODES.slice(0, 6).map(categoryLabel), labels)
  assert.deepEqual(
    ['B', 'AR', 'PAUD', 'ACR', 'GPN_A', 'APR']
      .sort((a, b) => categoryRank(a) - categoryRank(b))
      .map(categoryLabel),
    labels
  )
  assert.equal(categoryLabel('Anak Remaja'), 'AR')
  assert.equal(categoryLabel('PENDIDIK_MT'), 'PENDIDIK_MT')
})
