import { z } from 'zod'
import { type Tables } from '@/lib/database.types'
import {
  calendarDate,
  calendarDateKey,
  calendarDaysBetween,
  calendarTimeKey,
  shiftCalendarDate,
} from './calendar-dates'
import { type EventCalendarEvent } from './components/event-calendar'

export type GenerusActivity = Tables<'generus_activities'>
type ActivityFields = Pick<
  GenerusActivity,
  | 'title'
  | 'starts_on'
  | 'ends_on'
  | 'start_time'
  | 'end_time'
  | 'activity_type'
  | 'location'
  | 'person_in_charge'
  | 'notes'
  | 'kelompok_id'
  | 'category_id'
>

export const repeats = z.enum(['none', 'weekly', 'monthly'])
export type RepeatFrequency = z.infer<typeof repeats>
export type ActivityScope = 'one' | 'following'
export type ActivitySlot = Pick<
  ActivityFields,
  'starts_on' | 'ends_on' | 'start_time' | 'end_time'
>

const optionalDate = z.iso.date('Enter a valid date.').or(z.literal(''))
const optionalTime = z.iso
  .time({ precision: -1, message: 'Enter a valid time.' })
  .or(z.literal(''))
const optionalLookup = z.uuid().or(z.literal('none'))

export const activityForm = z
  .object({
    title: z.string().trim().min(1, 'Enter an activity name.'),
    starts_on: z.iso.date('Enter a start date.'),
    ends_on: optionalDate,
    start_time: optionalTime,
    end_time: optionalTime,
    activity_type: z.string().trim(),
    location: z.string().trim(),
    person_in_charge: z.string().trim(),
    notes: z.string().trim(),
    kelompok_id: optionalLookup,
    category_id: optionalLookup,
    repeat: repeats,
    repeat_until: optionalDate,
  })
  .superRefine((values, context) => {
    if (values.ends_on && values.ends_on < values.starts_on) {
      context.addIssue({
        code: 'custom',
        path: ['ends_on'],
        message: 'The end date must be on or after the start date.',
      })
    }

    if (
      values.end_time &&
      (!values.start_time ||
        ((values.ends_on || values.starts_on) === values.starts_on &&
          values.end_time <= values.start_time))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['end_time'],
        message: 'The end time must be after the start time.',
      })
    }

    if (
      values.repeat !== 'none' &&
      (!values.repeat_until || values.repeat_until < values.starts_on)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['repeat_until'],
        message: 'The repeat end date must be on or after the start date.',
      })
    }
  })

type ActivityForm = z.infer<typeof activityForm>

export function activityFields(values: ActivityForm): ActivityFields {
  return {
    title: values.title,
    starts_on: values.starts_on,
    ends_on: values.ends_on || null,
    start_time: values.start_time || null,
    end_time: values.end_time || null,
    activity_type: values.activity_type || null,
    location: values.location || null,
    person_in_charge: values.person_in_charge || null,
    notes: values.notes || null,
    kelompok_id: values.kelompok_id !== 'none' ? values.kelompok_id : null,
    category_id: values.category_id !== 'none' ? values.category_id : null,
  }
}

export function activityChanges(
  previous: ActivityFields,
  next: ActivityFields
): Partial<ActivityFields> {
  const duration = (activity: ActivityFields) =>
    activity.ends_on
      ? calendarDaysBetween(activity.starts_on, activity.ends_on)
      : null
  return Object.fromEntries(
    Object.entries(next).filter(([field, value]) => {
      const key = field as keyof ActivityFields
      if (key === 'start_time' || key === 'end_time') {
        return previous[key]?.slice(0, 5) !== next[key]?.slice(0, 5)
      }
      if (key === 'ends_on') return duration(previous) !== duration(next)
      return previous[key] !== value
    })
  )
}

export function activitySlot(
  start: Date,
  end: Date,
  allDay: boolean
): ActivitySlot {
  const startsOn = calendarDateKey(start)
  const endsOn = calendarDateKey(allDay ? new Date(end.getTime() - 1) : end)
  return {
    starts_on: startsOn,
    ends_on: endsOn === startsOn ? null : endsOn,
    start_time: allDay ? null : calendarTimeKey(start),
    end_time: allDay ? null : calendarTimeKey(end),
  }
}

export function toCalendarEvent(activity: GenerusActivity): EventCalendarEvent {
  const start = calendarDate(
    activity.starts_on,
    activity.start_time ?? undefined
  )
  const lastDay = activity.ends_on ?? activity.starts_on
  const endOfLastDay = calendarDate(shiftCalendarDate(lastDay, 1))
  let end = endOfLastDay

  if (activity.end_time) {
    end = calendarDate(lastDay, activity.end_time)
  } else if (activity.start_time && !activity.ends_on) {
    end = new Date(
      Math.min(start.getTime() + 30 * 60_000, endOfLastDay.getTime())
    )
  }

  return {
    id: activity.id,
    title: activity.title,
    start,
    end,
    allDay: activity.start_time === null,
    startOnly: Boolean(activity.start_time && !activity.end_time),
    color: 'primary',
    location: activity.location ?? undefined,
  }
}
