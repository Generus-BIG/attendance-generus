import assert from 'node:assert/strict'
import test from 'node:test'
import { venueSchema } from '../../lib/schema.ts'
import { attendancePosition, checkFix, getLocationIssue } from './location.ts'
import { missingVenueColumn } from './venue-error.ts'
import { parseVenueQuery } from './venue-query.ts'

const venue = { name: 'Fixture', lat: 0, lng: 0, radius: 100 }
const fix = { lat: 0, lng: 0, accuracy: 10 }

test('legacy forms and Izin skip geolocation entirely', async () => {
  assert.equal(await attendancePosition('hadir', null), undefined)
  assert.equal(await attendancePosition('hadir'), undefined)
  assert.equal(await attendancePosition('izin', venue), undefined)
})

test('fix must be valid, accurate and inside the configured radius', () => {
  checkFix(venue, { ...fix, lng: 0.00089 })
  assert.throws(() => checkFix(venue, { ...fix, lng: 0.00091 }), {
    message: 'LOCATION_OUTSIDE',
    distance: 101,
  })
  assert.throws(() => checkFix(venue, { ...fix, lat: 91 }), /LOCATION_REQUIRED/)
  for (const accuracy of [0, 101, NaN])
    assert.throws(
      () => checkFix(venue, { ...fix, accuracy }),
      /LOCATION_INACCURATE/
    )
  assert.throws(
    () => checkFix({ ...venue, radius: 9 }, fix),
    /LOCATION_INACCURATE/
  )
  checkFix({ ...venue, lat: 80 }, { ...fix, lat: 80, lng: 0.004 })
})

test('venue drafts and server errors fail safely', () => {
  assert.equal(venueSchema.safeParse(venue).success, true)
  for (const invalid of [
    { name: ' ' },
    { lat: 92 },
    { lng: -181 },
    { radius: 0 },
    { radius: 1.2 },
    { radius: 100001 },
  ])
    assert.equal(venueSchema.safeParse({ ...venue, ...invalid }).success, false)
  assert.deepEqual(getLocationIssue({ message: 'LOCATION_OUTSIDE' }), {
    code: 'LOCATION_OUTSIDE',
  })
  assert.deepEqual(getLocationIssue(new Error('DENIED')), { code: 'DENIED' })
  assert.equal(getLocationIssue({ message: 'other' }), undefined)
})

test('Google Maps pairs keep precision, order, signs and boundary values', () => {
  for (const [text, lat, lng] of [
    [' -6.3752176, 106.7889728 ', -6.3752176, 106.7889728],
    ['−90,+180', -90, 180],
    ['0,0', 0, 0],
    ['90,-180', 90, -180],
  ]) {
    assert.deepEqual(parseVenueQuery(text), {
      kind: 'point',
      point: { lat, lng },
    })
  }
})
test('reject invalid pairs locally but keep place and address search', () => {
  for (const term of [
    '-91,106',
    '-6,181',
    '106.7889728,-6.3752176',
    '-6,',
    ' ,106',
    '-6.3,abc',
    'NaN,100',
    '-6.3 106.4',
    '1,2,3',
    '-6.4; 107',
    '6..1,100',
    '0x10,40',
  ])
    assert.equal(parseVenueQuery(term).kind, 'invalid', term)
  for (const term of [
    '',
    'Masjid BIG',
    'Jl. Raya 12, Depok',
    '123 Main Street',
    'Depok, 16435',
  ])
    assert.equal(parseVenueQuery(term).kind, 'place', term)
})

test('distinguish the missing radius migration from other form errors', () => {
  assert.equal(
    missingVenueColumn({
      code: 'PGRST204',
      message:
        "Could not find the 'venue' column of 'attendance_forms' in the schema cache",
    }),
    true
  )
  assert.equal(
    missingVenueColumn({
      code: '42703',
      message: 'column attendance_forms.venue does not exist',
    }),
    true
  )
  assert.equal(
    missingVenueColumn({
      code: 'PGRST204',
      message: "Missing 'banner' column",
    }),
    false
  )
  assert.equal(
    missingVenueColumn({ code: '42501', message: 'no access to venue' }),
    false
  )
})
