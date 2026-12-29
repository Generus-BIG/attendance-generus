import assert from 'node:assert/strict'
import test from 'node:test'
import { getAbsensiNavGroups } from '../../components/layout/data/sidebar-data-absensi.ts'
import { getLupgNavGroups } from '../../components/layout/data/sidebar-data-lupg.ts'
import { ROLES, ROUTE_ACCESS } from '../../lib/rbac.ts'
import {
  activityChanges,
  activityFields,
  activityForm,
  activitySlot,
  toCalendarEvent,
} from '../kalender-kegiatan/activity-model.ts'
import {
  calendarDate,
  calendarDateKey,
  calendarTimeKey,
  getVisibleRange,
  initialPlanningDate,
  wibCalendarNow,
} from '../kalender-kegiatan/calendar-dates.ts'
import { placeKanbanCard } from '../kanban/kanban-model.ts'

test('planning routes and the Absensi sidebar have matching admin access', () => {
  const paths = ['/admin/kanban', '/admin/kalender-kegiatan']
  for (const role of ROLES) {
    const allowed = role === 'admin' || role === 'super_admin'
    const groups = getAbsensiNavGroups(role)
    const planning = groups.find((group) => group.title === 'Planning')
    assert.deepEqual(
      planning?.items.map((item) => item.url) ?? [],
      allowed ? paths : []
    )
    for (const path of paths)
      assert.equal(ROUTE_ACCESS[path].includes(role), allowed)
    assert.equal(
      getLupgNavGroups(role)
        .flatMap((group) => group.items)
        .some((item) => paths.includes(item.url)),
      false
    )
  }
})

test('Kanban placement uses the visible neighbor without losing hidden cards', () => {
  const cards = [
    { id: 'card', status: 'inbox', revision: 1 },
    { id: 'hidden', status: 'todo', revision: 1 },
    { id: 'anchor', status: 'todo', revision: 1 },
  ]
  const move = { id: 'card', revision: 1, status: 'todo', beforeId: 'anchor' }
  assert.deepEqual(
    placeKanbanCard(cards, move).map(({ id }) => id),
    ['hidden', 'card', 'anchor']
  )
  assert.deepEqual(
    placeKanbanCard(cards, { ...move, beforeId: undefined }).map(
      ({ id }) => id
    ),
    ['hidden', 'anchor', 'card']
  )
  assert.strictEqual(
    placeKanbanCard(cards, { ...move, beforeId: 'stale' }),
    cards
  )
  assert.equal(cards[0].status, 'inbox')
})

test('the 2027 calendar defaults and ranges follow WIB across the year boundary', () => {
  assert.equal(
    initialPlanningDate(new Date('2026-12-07T04:00:00Z')),
    '2027-01-01'
  )
  const newYear = new Date('2026-12-31T17:00:00Z')
  assert.equal(calendarDateKey(wibCalendarNow(newYear)), '2027-01-01')
  assert.equal(calendarTimeKey(wibCalendarNow(newYear)), '00:00')
  assert.equal(
    initialPlanningDate(new Date('2027-09-23T17:00:00Z')),
    '2027-09-24'
  )
  const december = getVisibleRange('month', calendarDate('2027-12-01'), {
    weekStartsOn: 1,
  })
  assert.equal(calendarDateKey(december.start), '2027-11-29')
  assert.equal(calendarDateKey(december.end), '2028-01-10')
})

test('date-only activities and timed activities without an end use the entered WIB date', () => {
  const bare = {
    id: 'activity',
    title: 'Agenda',
    starts_on: '2027-03-14',
    ends_on: null,
    start_time: null,
    end_time: null,
    location: null,
  }
  const allDay = toCalendarEvent(bare)
  assert.equal(allDay.allDay, true)
  assert.equal(calendarDateKey(allDay.start), '2027-03-14')
  assert.equal(calendarDateKey(allDay.end), '2027-03-15')
  const timed = toCalendarEvent({ ...bare, start_time: '23:45:00' })
  assert.equal(timed.allDay, false)
  assert.equal(timed.startOnly, true)
  assert.equal(calendarTimeKey(timed.start), '23:45')
  assert.equal(calendarDateKey(timed.end), '2027-03-15')
  assert.equal(calendarTimeKey(timed.end), '00:00')
  assert.deepEqual(activitySlot(allDay.start, allDay.end, true), {
    starts_on: '2027-03-14',
    ends_on: null,
    start_time: null,
    end_time: null,
  })
})

test('activity edits send a date shift and explicit clears without resending unchanged fields', () => {
  const previous = {
    title: 'Agenda',
    starts_on: '2027-01-02',
    ends_on: '2027-01-03',
    start_time: '10:00:00',
    end_time: null,
    activity_type: null,
    location: 'GSG',
    person_in_charge: null,
    notes: null,
    kelompok_id: null,
    category_id: null,
  }
  const values = activityForm.parse({
    ...previous,
    starts_on: '2027-01-08',
    ends_on: '2027-01-09',
    start_time: '10:00',
    end_time: '',
    activity_type: '',
    location: '',
    person_in_charge: '',
    notes: '',
    kelompok_id: 'none',
    category_id: 'none',
    repeat: 'none',
    repeat_until: '',
  })
  assert.deepEqual(activityChanges(previous, activityFields(values)), {
    starts_on: '2027-01-08',
    location: null,
  })
  assert.equal(
    activityForm.safeParse({ ...values, start_time: '', end_time: '09:00' })
      .success,
    false
  )
  assert.equal(
    activityForm.safeParse({
      ...values,
      repeat: 'monthly',
      repeat_until: '2027-01-07',
    }).success,
    false
  )
})
