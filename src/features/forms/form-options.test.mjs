import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formCategoryLabels,
  formSearchScope,
  normalizeSearchText,
} from './form-options.ts'

test('APR does not imply ACR and the public hint only describes the allowed scope', () => {
  const allowedCategories = ['A', 'B', 'AR', 'APR']
  const form = { allowedCategories, formType: 'desa', kelompokName: 'Cakra' }
  assert.equal(formCategoryLabels(allowedCategories, true), 'Paud, ACR')
  assert.equal(
    formSearchScope(form),
    'Khusus peserta aktif dengan kategori APR, AR, GPN A, GPN B.'
  )
  assert.match(
    formSearchScope({
      ...form,
      formType: 'kelompok',
      allowedCategories: ['ACR'],
    }),
    /kelompok Cakra dengan kategori ACR/
  )
  assert.equal(formCategoryLabels(), 'AR, GPN A, GPN B')
  assert.equal(formCategoryLabels([]), '')
})

test('pasted name whitespace does not create separate participant searches', () => {
  assert.equal(normalizeSearchText('  RaiSha\t  Fixture  '), 'RaiSha Fixture')
  assert.equal(normalizeSearchText('   '), '')
})
