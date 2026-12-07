import assert from 'node:assert/strict'
import test from 'node:test'
import { mustinPlaceholder } from './mustin-placeholder.ts'

test('Mustin examples use bullets with space before each subtopic', () => {
  assert.equal(
    mustinPlaceholder('Sensus', ['Sensus Generus', 'Sensus Pendidik']),
    'Tulis temuan untuk tiap poin\n•  Sensus Generus …\n•  Sensus Pendidik …'
  )
  assert.equal(
    mustinPlaceholder('Sensus', [], '  '),
    'Tulis temuan / keputusan untuk Sensus...'
  )
})

test('Mustin converts alphabetic examples in saved placeholders and keeps their wording', () => {
  assert.equal(
    mustinPlaceholder(
      'Sensus',
      [],
      'Temuan\na. ACR\n  b. APR\nTambahkan keputusan.'
    ),
    'Temuan\n•  ACR\n  •  APR\nTambahkan keputusan.'
  )
  assert.equal(
    mustinPlaceholder('Sensus', [], 'Tulis temuan untuk: a. ACR; b. APR'),
    'Tulis temuan untuk:\n•  ACR\n•  APR'
  )
})
