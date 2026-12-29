import { useState, type FormEvent } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  activityForm,
  type ActivityScope,
  type ActivitySlot,
  type GenerusActivity,
  type RepeatFrequency,
} from '../activity-model'
import { type listActivityAudience } from '../activity-service'
import {
  calendarDaysBetween,
  formatActivityDate,
  shiftCalendarDate,
} from '../calendar-dates'

type Audience = Awaited<ReturnType<typeof listActivityAudience>>
type ActivityForm = ReturnType<typeof activityForm.parse>

export type ActivityPanel =
  | { mode: 'create'; id: string; slot: ActivitySlot }
  | { mode: 'view' | 'edit'; activity: GenerusActivity }

type ActivitySheetProps = {
  panel: ActivityPanel
  audience?: Audience
  busy: boolean
  deleting: boolean
  onClose: () => void
  onRestoreFocus: (event: Event) => void
  onEdit: () => void
  onSave: (values: ActivityForm, scope: ActivityScope) => void
  onDelete: (scope: ActivityScope) => void
}

export function ActivitySheet({
  panel,
  audience,
  busy,
  deleting,
  onClose,
  onRestoreFocus,
  onEdit,
  onSave,
  onDelete,
}: ActivitySheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteScope, setDeleteScope] = useState<ActivityScope>('one')
  const viewing = panel.mode === 'view'
  const activity = panel.mode === 'create' ? undefined : panel.activity

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <SheetContent
        lang='en'
        onCloseAutoFocus={onRestoreFocus}
        className='w-full gap-0 sm:max-w-lg [&>button]:end-2 [&>button]:top-2 [&>button]:grid [&>button]:size-11 [&>button]:place-items-center'
      >
        <SheetHeader className='border-b pe-16'>
          <SheetTitle className='wrap-anywhere'>
            {viewing
              ? activity?.title
              : activity
                ? 'Edit activity'
                : 'Add activity'}
          </SheetTitle>
          <SheetDescription>
            {viewing && activity
              ? formatActivityDate(activity.starts_on)
              : 'Times are in WIB.'}
          </SheetDescription>
        </SheetHeader>
        {viewing && activity ? (
          <ActivityDetails activity={activity} audience={audience} />
        ) : (
          <ActivityFormFields
            activity={activity}
            slot={panel.mode === 'create' ? panel.slot : panel.activity}
            audience={audience}
            disabled={busy}
            onSave={onSave}
          />
        )}
        <SheetFooter className='flex-row flex-wrap justify-end gap-2 border-t pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6'>
          {viewing ? (
            <>
              <Button
                type='button'
                variant='ghost'
                aria-label='Delete activity'
                className='size-11 text-destructive hover:text-destructive'
                onClick={() => {
                  setDeleteScope('one')
                  setConfirmDelete(true)
                }}
                disabled={busy}
              >
                <Trash2 aria-hidden='true' />
              </Button>
              <Button
                type='button'
                className='min-h-11'
                onClick={onEdit}
                disabled={busy}
              >
                <Pencil aria-hidden='true' /> Edit
              </Button>
            </>
          ) : (
            <Button
              type='submit'
              form='generus-activity-form'
              className='min-h-11'
              disabled={busy}
            >
              Save
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
      {activity && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title='Delete activity?'
          desc={`“${activity.title}” will be removed from the calendar.`}
          confirmText='Delete activity'
          cancelBtnText='Cancel'
          handleConfirm={() => onDelete(deleteScope)}
          isLoading={deleting}
          destructive
        >
          {activity.series_id && (
            <ScopeSelect
              id='activity-delete-scope'
              value={deleteScope}
              onChange={setDeleteScope}
              disabled={deleting}
            />
          )}
        </ConfirmDialog>
      )}
    </Sheet>
  )
}

function ActivityDetails({
  activity,
  audience,
}: {
  activity: GenerusActivity
  audience?: Audience
}) {
  const details = [
    {
      label: 'Start time',
      value: activity.start_time && `${activity.start_time.slice(0, 5)} WIB`,
    },
    {
      label: 'End date',
      value: activity.ends_on && formatActivityDate(activity.ends_on),
    },
    {
      label: 'End time',
      value: activity.end_time && `${activity.end_time.slice(0, 5)} WIB`,
    },
    { label: 'Activity type', value: activity.activity_type },
    { label: 'Location', value: activity.location },
    { label: 'Person in charge', value: activity.person_in_charge },
    {
      label: 'Group',
      value: audience?.kelompok.find(
        (choice) => choice.id === activity.kelompok_id
      )?.value,
    },
    {
      label: 'Generus category',
      value: audience?.categories.find(
        (choice) => choice.id === activity.category_id
      )?.value,
    },
    { label: 'Notes', value: activity.notes },
  ].filter((detail) => detail.value)

  return (
    <div className='min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6'>
      {!activity.start_time && (
        <p className='text-sm text-muted-foreground'>All day</p>
      )}
      {details.length > 0 && (
        <dl className='grid gap-4'>
          {details.map(({ label, value }) => (
            <div
              key={label}
              className='grid gap-1 border-b pb-3 last:border-b-0'
            >
              <dt className='text-sm font-medium text-muted-foreground'>
                {label}
              </dt>
              <dd className='text-sm wrap-anywhere whitespace-pre-wrap'>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

type ActivityFormProps = {
  slot: ActivitySlot
  activity?: GenerusActivity
  audience?: Audience
  disabled: boolean
  onSave: (values: ActivityForm, scope: ActivityScope) => void
}

function ActivityFormFields({
  slot,
  activity,
  audience,
  disabled,
  onSave,
}: ActivityFormProps) {
  const [startsOn, setStartsOn] = useState(slot.starts_on)
  const [endsOn, setEndsOn] = useState(slot.ends_on ?? '')
  const [startTime, setStartTime] = useState(slot.start_time?.slice(0, 5) ?? '')
  const [endTime, setEndTime] = useState(slot.end_time?.slice(0, 5) ?? '')
  const [repeat, setRepeat] = useState<RepeatFrequency>('none')
  const [scope, setScope] = useState<ActivityScope>('one')
  const [errors, setErrors] = useState<string[]>([])

  function changeStartDate(value: string) {
    if (startsOn && value && endsOn) {
      setEndsOn(shiftCalendarDate(endsOn, calendarDaysBetween(startsOn, value)))
    }
    setStartsOn(value)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const form = new FormData(event.currentTarget)
    const result = activityForm.safeParse({
      title: form.get('title'),
      starts_on: startsOn,
      ends_on: endsOn,
      start_time: startTime,
      end_time: endTime,
      activity_type: form.get('activity_type'),
      location: form.get('location'),
      person_in_charge: form.get('person_in_charge'),
      notes: form.get('notes'),
      kelompok_id: form.get('kelompok_id') ?? activity?.kelompok_id ?? 'none',
      category_id: form.get('category_id') ?? activity?.category_id ?? 'none',
      repeat,
      repeat_until: form.get('repeat_until') ?? '',
    })
    if (!result.success) {
      setErrors(result.error.issues.map((issue) => issue.message))
      return
    }
    setErrors([])
    onSave(result.data, scope)
  }

  return (
    <form
      id='generus-activity-form'
      className='min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6'
      onSubmit={submit}
    >
      <fieldset disabled={disabled} className='grid gap-5'>
        <div className='grid gap-2'>
          <Label htmlFor='activity-title'>Activity name</Label>
          <Input
            id='activity-title'
            name='title'
            required
            defaultValue={activity?.title}
            className='h-11 text-base'
          />
        </div>
        <fieldset className='grid gap-3'>
          <legend className='mb-2 text-sm font-medium'>Schedule</legend>
          <div className='grid gap-3 min-[360px]:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)]'>
            <div className='grid min-w-0 gap-2'>
              <Label htmlFor='activity-start-date'>Start date</Label>
              <Input
                id='activity-start-date'
                type='date'
                required
                value={startsOn}
                onChange={(event) => changeStartDate(event.target.value)}
                className='h-11 min-w-0 text-base'
              />
            </div>
            <div className='grid min-w-0 gap-2'>
              <Label htmlFor='activity-start-time'>Start time</Label>
              <Input
                id='activity-start-time'
                type='time'
                value={startTime}
                onChange={(event) => {
                  setStartTime(event.target.value)
                  if (!event.target.value) setEndTime('')
                }}
                className='h-11 min-w-0 text-base'
              />
            </div>
            <div className='grid min-w-0 gap-2'>
              <Label htmlFor='activity-end-date'>End date</Label>
              <Input
                id='activity-end-date'
                type='date'
                min={startsOn || undefined}
                value={endsOn}
                onChange={(event) => setEndsOn(event.target.value)}
                className='h-11 min-w-0 text-base'
              />
            </div>
            <div className='grid min-w-0 gap-2'>
              <Label htmlFor='activity-end-time'>End time</Label>
              <Input
                id='activity-end-time'
                type='time'
                disabled={!startTime}
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                className='h-11 min-w-0 text-base'
              />
            </div>
          </div>
          <p className='text-xs text-muted-foreground'>
            Leave the times blank for an all-day activity.
          </p>
        </fieldset>
        {activity?.series_id && (
          <ScopeSelect
            id='activity-edit-scope'
            value={scope}
            onChange={setScope}
            disabled={disabled}
          />
        )}
        {!activity && (
          <div className='grid gap-3 min-[420px]:grid-cols-2'>
            <div className='grid gap-2'>
              <Label htmlFor='activity-repeat'>Repeat</Label>
              <Select
                value={repeat}
                onValueChange={(value) => setRepeat(value as RepeatFrequency)}
                disabled={disabled}
              >
                <SelectTrigger id='activity-repeat' className='min-h-11 w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='none'>Once</SelectItem>
                  <SelectItem value='weekly'>Weekly</SelectItem>
                  <SelectItem value='monthly'>Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {repeat !== 'none' && (
              <div className='grid gap-2'>
                <Label htmlFor='activity-repeat-until'>Repeat until</Label>
                <Input
                  id='activity-repeat-until'
                  name='repeat_until'
                  type='date'
                  required
                  min={startsOn}
                  defaultValue={startsOn ? startsOn.slice(0, 4) + '-12-31' : ''}
                  className='h-11 text-base'
                />
              </div>
            )}
          </div>
        )}
        <details
          open={
            activity &&
            Boolean(
              activity.activity_type ||
              activity.location ||
              activity.person_in_charge ||
              activity.kelompok_id ||
              activity.category_id ||
              activity.notes
            )
              ? true
              : undefined
          }
        >
          <summary className='min-h-11 cursor-pointer py-3 text-sm font-medium [&::marker]:text-muted-foreground'>
            Additional details
          </summary>
          <div className='grid gap-4 pt-2 pb-1'>
            <div className='grid gap-2'>
              <Label htmlFor='activity-type'>Activity type</Label>
              <Input
                id='activity-type'
                name='activity_type'
                defaultValue={activity?.activity_type ?? ''}
                className='h-11 text-base'
              />
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='activity-location'>Location</Label>
              <Input
                id='activity-location'
                name='location'
                defaultValue={activity?.location ?? ''}
                className='h-11 text-base'
              />
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='activity-pic'>Person in charge</Label>
              <Input
                id='activity-pic'
                name='person_in_charge'
                defaultValue={activity?.person_in_charge ?? ''}
                className='h-11 text-base'
              />
            </div>
            <div className='grid gap-3 min-[420px]:grid-cols-2'>
              <AudienceSelect
                name='kelompok_id'
                label='Group'
                choices={audience?.kelompok}
                initial={activity?.kelompok_id}
                disabled={disabled}
              />
              <AudienceSelect
                name='category_id'
                label='Generus category'
                choices={audience?.categories}
                initial={activity?.category_id}
                disabled={disabled}
              />
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='activity-notes'>Notes</Label>
              <Textarea
                id='activity-notes'
                name='notes'
                defaultValue={activity?.notes ?? ''}
                rows={3}
                className='text-base'
              />
            </div>
          </div>
        </details>
        {errors.length > 0 && (
          <p role='alert' className='text-sm text-destructive'>
            {errors.join(' ')}
          </p>
        )}
      </fieldset>
    </form>
  )
}

function AudienceSelect({
  name,
  label,
  choices,
  initial,
  disabled,
}: {
  name: 'kelompok_id' | 'category_id'
  label: string
  choices?: Audience['kelompok']
  initial?: string | null
  disabled: boolean
}) {
  return (
    <div className='grid min-w-0 gap-2'>
      <Label htmlFor={name}>{label}</Label>
      <Select
        name={name}
        defaultValue={initial ?? 'none'}
        disabled={disabled || !choices}
      >
        <SelectTrigger id={name} className='min-h-11 w-full'>
          <SelectValue placeholder='Loading choices…' />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='none'>Unspecified</SelectItem>
          {choices?.map((choice) => (
            <SelectItem key={choice.id} value={choice.id}>
              {choice.value}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function ScopeSelect({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string
  value: ActivityScope
  disabled: boolean
  onChange: (scope: ActivityScope) => void
}) {
  return (
    <div className='grid gap-2'>
      <Label htmlFor={id}>Apply to</Label>
      <Select
        value={value}
        onValueChange={(next) => onChange(next as ActivityScope)}
        disabled={disabled}
      >
        <SelectTrigger id={id} className='min-h-11 w-full'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='one'>This activity</SelectItem>
          <SelectItem value='following'>
            This and following activities
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
