const wibClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const dateLabel = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'full',
  timeZone: 'UTC',
})

// The calendar uses UTC coordinates to keep WIB wall times independent of the browser timezone.
export function calendarDay(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0
) {
  const date = new Date(0)
  date.setUTCFullYear(year, month, day)
  date.setUTCHours(hour, minute, 0, 0)
  return date
}

export type EventCalendarView = 'week' | 'month' | 'agenda'
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6

export function startOfCalendarDay(date: Date) {
  return calendarDay(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  )
}

export function addCalendarDays(date: Date, days: number) {
  return calendarDay(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + days
  )
}

export function startOfCalendarWeek(date: Date, weekStartsOn: WeekdayIndex) {
  const day = startOfCalendarDay(date)
  return addCalendarDays(day, -((day.getUTCDay() - weekStartsOn + 7) % 7))
}

export function getVisibleRange(
  view: EventCalendarView,
  date: Date,
  {
    weekStartsOn = 0,
    agendaDays = 14,
  }: { weekStartsOn?: WeekdayIndex; agendaDays?: number } = {}
) {
  if (view === 'week') {
    const start = startOfCalendarWeek(date, weekStartsOn)
    return { start, end: addCalendarDays(start, 7) }
  }
  if (view === 'month') {
    const first = calendarDay(date.getUTCFullYear(), date.getUTCMonth(), 1)
    const start = startOfCalendarWeek(first, weekStartsOn)
    return { start, end: addCalendarDays(start, 42) }
  }
  const start = startOfCalendarDay(date)
  return { start, end: addCalendarDays(start, agendaDays) }
}

export function calendarDate(date: string, time = '00:00') {
  return new Date(`${date}T${time.slice(0, 5)}:00Z`)
}

export function calendarDateKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function calendarTimeKey(date: Date) {
  return date.toISOString().slice(11, 16)
}

export function wibCalendarNow(now = new Date()) {
  const parts = Object.fromEntries(
    wibClock.formatToParts(now).map(({ type, value }) => [type, value])
  )
  return calendarDate(
    `${parts.year}-${parts.month}-${parts.day}`,
    `${parts.hour}:${parts.minute}`
  )
}

export function initialPlanningDate(now?: Date) {
  const today = calendarDateKey(wibCalendarNow(now))
  return today < '2027-01-01' ? '2027-01-01' : today
}

export function formatActivityDate(date: string) {
  return dateLabel.format(calendarDate(date))
}

const dayMilliseconds = 86_400_000

export function calendarDaysBetween(start: string, end: string) {
  return (
    (calendarDate(end).getTime() - calendarDate(start).getTime()) /
    dayMilliseconds
  )
}

export function shiftCalendarDate(date: string, days: number) {
  const shifted = calendarDate(date)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return calendarDateKey(shifted)
}
