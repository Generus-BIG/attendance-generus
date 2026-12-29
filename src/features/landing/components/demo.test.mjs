import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialMeeting, meetingSummary } from './demo.ts'

test('Hadir and Izin change the meeting recap, not the sample census', () => {
  const initial = meetingSummary(initialMeeting)
  assert.equal(initial.present, 2)
  assert.equal(initial.excused, 1)
  for (const status of ['Hadir', 'Izin']) {
    const next = meetingSummary(initialMeeting.map(() => status))
    assert.deepEqual(next.roster, initial.roster)
    assert.equal(next.present, status === 'Hadir' ? 3 : 0)
    assert.equal(next.excused, status === 'Izin' ? 3 : 0)
  }
})

test('adding the example participant changes both the roster and recap until reset', () => {
  const initial = meetingSummary(initialMeeting)
  const next = meetingSummary([...initialMeeting, 'Hadir'])
  assert.deepEqual(next.roster, [...initial.roster, initial.nextParticipant])
  assert.equal(next.present, initial.present + 1)
  assert.equal(next.excused, initial.excused)
  assert.equal(next.nextParticipant, undefined)
  assert.deepEqual(meetingSummary(initialMeeting), initial)
})
