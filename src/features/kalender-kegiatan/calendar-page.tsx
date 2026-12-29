import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarRange, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Main } from '@/components/layout/main'
import { isPlanningConflict } from '@/features/absensi-planning/errors'
import { PlanningHeader } from '@/features/absensi-planning/planning-header'
import { usePlanningUserId } from '@/features/absensi-planning/use-planning-user-id'
import { useSheetFocus } from '@/features/absensi-planning/use-sheet-focus'
import {
  activityChanges,
  activityFields,
  activitySlot,
  toCalendarEvent,
  type ActivitySlot,
} from './activity-model'
import {
  createGenerusActivities,
  deleteGenerusActivities,
  listActivityAudience,
  listGenerusActivities,
  updateGenerusActivities,
} from './activity-service'
import {
  calendarDate,
  calendarDateKey,
  calendarDay,
  getVisibleRange,
  initialPlanningDate,
  type EventCalendarView,
} from './calendar-dates'
import { ActivitySheet, type ActivityPanel } from './components/activity-sheet'
import {
  EventCalendar,
  type EventCalendarLabels,
} from './components/event-calendar'

const views = ['month', 'week', 'agenda'] satisfies EventCalendarView[]
const calendarLabels: Partial<EventCalendarLabels> = {
  events: (count) => `${count} ${count === 1 ? 'activity' : 'activities'}`,
  noEvents: 'No activities scheduled',
  noEventsDescription: '',
  loading: 'Loading activities',
}

const weekStartsOn = 1
const agendaDays = 14
const monthFormatter = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  timeZone: 'UTC',
})
const months = Array.from({ length: 12 }, (_, index) =>
  monthFormatter.format(calendarDay(2027, index, 1))
)

type CalendarPageProps = {
  date?: string
  view?: EventCalendarView
  onDateChange: (date: string) => void
  onViewChange: (view: EventCalendarView) => void
}

export function CalendarPage(props: CalendarPageProps) {
  const userId = usePlanningUserId()
  return userId ? (
    <CalendarWorkspace key={userId} {...props} userId={userId} />
  ) : null
}

function CalendarWorkspace({
  userId,
  date,
  view = 'month',
  onDateChange,
  onViewChange,
}: CalendarPageProps & { userId: string }) {
  const [panel, setPanel] = useState<ActivityPanel | null>(null)
  const sheetFocus = useSheetFocus()
  const queryClient = useQueryClient()
  const selectedDay = calendarDate(date ?? initialPlanningDate())
  const range = getVisibleRange(view, selectedDay, { weekStartsOn, agendaDays })
  const from = calendarDateKey(range.start)
  const through = calendarDateKey(range.end)
  const queryPrefix = ['absensi', 'activities', userId] as const
  const activities = useQuery({
    queryKey: [...queryPrefix, from, through],
    queryFn: ({ signal }) => listGenerusActivities(from, through, signal),
  })
  const audience = useQuery({
    queryKey: ['absensi', 'activity-audience', userId],
    queryFn: ({ signal }) => listActivityAudience(signal),
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryPrefix })
  const notifyError = (error: unknown, message: string) => {
    toast.error(
      isPlanningConflict(error)
        ? 'This activity changed. Reopen it to load the latest version.'
        : message
    )
  }
  const create = useMutation({
    mutationFn: createGenerusActivities,
    onSuccess: () => {
      setPanel(null)
      toast.success('Activity added.')
    },
    onError: (error) =>
      notifyError(
        error,
        'Could not add the activity. Check the schedule and try again.'
      ),
    onSettled: refresh,
  })
  const update = useMutation({
    mutationFn: updateGenerusActivities,
    onSuccess: () => {
      setPanel(null)
      toast.success('Activity saved.')
    },
    onError: (error) =>
      notifyError(
        error,
        'Could not save the changes. Check the schedule for the selected activities.'
      ),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: deleteGenerusActivities,
    onSuccess: () => {
      setPanel(null)
      toast.success('Activity deleted.')
    },
    onError: (error) =>
      notifyError(error, 'Could not delete the activity. Try again.'),
    onSettled: refresh,
  })
  const busy = create.isPending || update.isPending || remove.isPending
  const addActivity = (slot: ActivitySlot) => {
    if (busy) return
    sheetFocus.remember()
    setPanel({ mode: 'create', id: crypto.randomUUID(), slot })
  }
  const rows = activities.data ?? []
  const selectedActivity =
    panel && panel.mode !== 'create' ? panel.activity : undefined

  return (
    <>
      <PlanningHeader />
      <Main fluid lang='en' className='min-w-0 space-y-5'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight'>
              Event Calendar
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Western Indonesia Time (WIB)
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <MonthJump date={selectedDay} onChange={onDateChange} />
            <Button
              className='min-h-11'
              disabled={busy}
              onClick={() =>
                addActivity({
                  starts_on: calendarDateKey(selectedDay),
                  ends_on: null,
                  start_time: null,
                  end_time: null,
                })
              }
            >
              <Plus aria-hidden='true' /> Add activity
            </Button>
          </div>
        </div>
        {(activities.isError || audience.isError) && (
          <div
            role='alert'
            className='flex flex-wrap items-center gap-3 text-sm'
          >
            <span>
              {activities.isError
                ? 'Could not load activities.'
                : 'Could not load groups and categories.'}
            </span>
            <Button
              variant='outline'
              className='min-h-11'
              onClick={() => {
                if (activities.isError) void activities.refetch()
                if (audience.isError) void audience.refetch()
              }}
            >
              Retry
            </Button>
          </div>
        )}
        <EventCalendar
          events={rows.map(toCalendarEvent)}
          date={selectedDay}
          view={view}
          views={views}
          onDateChange={(next) => onDateChange(calendarDateKey(next))}
          onViewChange={onViewChange}
          onSlotClick={(start, end, details) =>
            addActivity(activitySlot(start, end, details.allDay))
          }
          onEventClick={(event, details) => {
            const activity = rows.find((row) => row.id === event.id)
            if (!activity || busy) return
            sheetFocus.remember(details.element)
            setPanel({ mode: 'view', activity })
          }}
          weekStartsOn={weekStartsOn}
          agendaDays={agendaDays}
          maxEventsPerDay={2}
          locale='en-GB'
          labels={calendarLabels}
          selectedEventId={selectedActivity?.id ?? null}
          loading={activities.isPending}
        />
      </Main>
      {panel && (
        <ActivitySheet
          key={panel.mode === 'create' ? panel.id : panel.activity.id}
          panel={panel}
          audience={audience.data}
          busy={busy}
          deleting={remove.isPending}
          onClose={() => setPanel(null)}
          onRestoreFocus={sheetFocus.restore}
          onEdit={() => {
            if (selectedActivity)
              setPanel({ mode: 'edit', activity: selectedActivity })
          }}
          onSave={(values, scope) => {
            const fields = activityFields(values)
            if (panel.mode === 'create') {
              create.mutate({
                id: panel.id,
                fields,
                repeat: values.repeat,
                repeatUntil:
                  values.repeat !== 'none' ? values.repeat_until : undefined,
              })
              return
            }
            const { id, revision } = panel.activity
            const changes = activityChanges(panel.activity, fields)
            if (Object.keys(changes).length > 0) {
              update.mutate({ id, revision, scope, changes })
            } else {
              setPanel({ mode: 'view', activity: panel.activity })
            }
          }}
          onDelete={(scope) => {
            if (selectedActivity)
              remove.mutate({
                id: selectedActivity.id,
                revision: selectedActivity.revision,
                scope,
              })
          }}
        />
      )}
    </>
  )
}

function MonthJump({
  date,
  onChange,
}: {
  date: Date
  onChange: (date: string) => void
}) {
  const [open, setOpen] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const year = Number(values.get('year'))
    const month = Number(values.get('month'))
    onChange(calendarDateKey(calendarDay(year, month, 1)))
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant='outline' className='min-h-11'>
          <CalendarRange aria-hidden='true' /> Jump to month
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-72 max-w-[calc(100vw-2rem)]'>
        <form onSubmit={submit} className='grid gap-4'>
          <div className='grid grid-cols-[minmax(0,1fr)_6rem] gap-2'>
            <div className='grid gap-2'>
              <Label htmlFor='planning-month'>Month</Label>
              <Select name='month' defaultValue={String(date.getUTCMonth())}>
                <SelectTrigger id='planning-month' className='min-h-11 w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {months.map((month, index) => (
                    <SelectItem key={month} value={String(index)}>
                      {month}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='planning-year'>Year</Label>
              <Input
                id='planning-year'
                name='year'
                type='number'
                required
                min={1}
                max={9999}
                defaultValue={date.getUTCFullYear()}
                className='h-11 text-base'
              />
            </div>
          </div>
          <Button type='submit' className='min-h-11'>
            Go to month
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
