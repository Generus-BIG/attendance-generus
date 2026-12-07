import assert from 'node:assert/strict'
import test from 'node:test'
import { isCalendarMonthKey } from './month-utils.ts'
import {
  calculateAttendancePercent,
  calculateAverageAttendancePercent,
  getHafalanPredicate,
} from './program-attendance.ts'

test('maps PHQ mastery across all predicate thresholds', () => {
  assert.deepEqual([90, 80, 70, 60, 59].map(getHafalanPredicate), [
    'Mumtaz',
    'Jayyid Jiddan',
    'Jayyid',
    'Maqbul',
    'Dhaif',
  ])
})

test('uses scheduled meetings as the denominator and counts only hadir', () => {
  assert.equal(
    calculateAttendancePercent(['hadir', 'izin', 'sakit', 'alpa']),
    25
  )
  assert.equal(calculateAttendancePercent(['hadir'], 2), 50)
  assert.equal(
    calculateAttendancePercent(['hadir', 'izin', 'sakit', 'alpa'], 2),
    50
  )
  assert.equal(calculateAttendancePercent([], 2), 0)
  assert.equal(calculateAttendancePercent(['hadir'], 0), 0)
  assert.equal(calculateAttendancePercent([]), 0)
  assert.ok(
    Math.abs(
      calculateAttendancePercent(['hadir', 'alpa', 'alpa'], 3) - 100 / 3
    ) < 1e-12
  )
})

test('excludes groups without meetings from the attendance average', () => {
  assert.equal(
    calculateAverageAttendancePercent([
      { attendance: 0, meetingCount: 2 },
      { attendance: 100, meetingCount: 0 },
    ]),
    0
  )
  assert.equal(
    calculateAverageAttendancePercent([{ attendance: 0, meetingCount: 0 }]),
    null
  )
})

test('accepts calendar month keys from January through December', () => {
  assert.deepEqual(
    ['2026-01', '2026-12', '2026-00', '2026-13'].map(isCalendarMonthKey),
    [true, true, false, false]
  )
})
