import { useState } from 'react'
import { format, parse, addHours } from 'date-fns'
import { hashKey, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Check, Pick, Hint } from './controls'
import {
  type Config,
  type Summary,
  type Panel,
  type Visual,
  visualDefaults,
  policies,
  toggle,
} from './model'
import { sources } from './service'

const switches: [Exclude<keyof Visual, 'seconds'>, string][] = [
  ['numbers', 'Temporary random numbers'],
  ['sound', 'Wheel sound'],
  ['fanfare', 'Winner sound'],
  ['confetti', 'Confetti'],
  ['title', 'Event name'],
  ['prize', 'Prize name'],
  ['origin', 'Home group'],
  ['category', 'Winner category on shared screen'],
]
function initial(src?: Summary): Config {
  const now = new Date()
  return {
    title: '',
    description: '',
    location: '',
    forms: [],
    start: format(now, "yyyy-MM-dd'T'HH:mm"),
    end: format(addHours(now, 4), "yyyy-MM-dd'T'HH:mm"),
    fgd: true,
    games: true,
    wheel: true,
    policy: 'event',
    calendar: '',
    ...src?.config,
    visual: { ...visualDefaults, ...src?.config.visual },
  }
}
export function ConfigForm({
  src,
  template,
  locked,
  save,
}: {
  src?: Summary
  template?: Summary
  locked?: boolean
  save: (c: Config, prizes?: boolean, staff?: boolean) => Promise<boolean>
}) {
  const [config, set] = useState(() =>
    template
      ? {
          ...initial(template),
          forms: [],
          calendar: '',
          title: 'Copy of ' + template.config.title,
        }
      : initial(src)
  )
  const [copyStaff, staff] = useState(false)
  const [copyPrizes, prizes] = useState(true)
  const [baseline, reset] = useState(src?.config)
  const stale = hashKey([baseline]) !== hashKey([src?.config])
  const [saving, busy] = useState(false)
  const [q, search] = useState('')
  const { data, error } = useQuery({
    queryKey: ['events', 'sources'],
    queryFn: sources,
  })
  function patch(v: Partial<Config>) {
    set({ ...config, ...v })
  }
  const forms = data?.forms ?? []
  return (
    <form
      className='grid max-w-3xl gap-4 text-sm'
      onSubmit={async (e) => {
        e.preventDefault()
        if (stale) return
        busy(true)
        try {
          if (await save(config, copyPrizes, copyStaff)) reset(config)
        } finally {
          busy(false)
        }
      }}
    >
      <label>
        Event name
        <Input
          required
          maxLength={120}
          value={config.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder='Example event'
        />
      </label>
      <div className='grid gap-3 sm:grid-cols-2'>
        {(['start', 'end'] as const).map((k) => (
          <label key={k} className='min-w-0'>
            {k === 'start' ? 'Start' : 'End'} (WIB)
            <Input
              type='datetime-local'
              required
              value={config[k]}
              onChange={(e) => patch({ [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <label>
        Location
        <Input
          value={config.location}
          onChange={(e) => patch({ location: e.target.value })}
        />
      </label>
      <label>
        Description
        <Textarea
          rows={2}
          value={config.description}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </label>
      {data?.calendar.length ? (
        <label className='grid gap-1'>
          Activity calendar {!src && '(sets the start date)'}
          <Pick
            value={config.calendar}
            onChange={(e) => {
              const calendar = e.target.value
              const activity = data.calendar.find((c) => c.id === calendar)
              if (!activity || src) {
                patch({ calendar })
                return
              }
              const date = parse(activity.starts_on, 'yyyy-MM-dd', new Date())
              const start =
                format(date, 'yyyy-MM-dd') +
                (config.start.slice(10) || 'T08:00')
              const duration = +new Date(config.end) - +new Date(config.start)
              patch({
                calendar,
                title: config.title.trim() || activity.title,
                start,
                end: format(
                  new Date(
                    +new Date(start) + (duration > 0 ? duration : 14400000)
                  ),
                  "yyyy-MM-dd'T'HH:mm"
                ),
              })
            }}
          >
            <option value=''>No calendar link</option>
            {data.calendar.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.starts_on})
              </option>
            ))}
          </Pick>
        </label>
      ) : (
        data && (
          <Hint>
            No activities scheduled.{' '}
            <Link
              className='underline'
              to='/admin/kalender-kegiatan'
              target='_blank'
              rel='noreferrer'
            >
              Open activity calendar
            </Link>
          </Hint>
        )
      )}
      <fieldset>
        <legend className='font-medium'>
          Attendance forms ({config.forms.length})
        </legend>
        <Input
          className='my-2'
          placeholder='Search attendance forms'
          aria-label='Search forms'
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {error ? (
          <Hint>{error.message}</Hint>
        ) : (
          <div className='max-h-44 overflow-auto rounded-md border px-3'>
            {forms
              .filter(
                (f) =>
                  config.forms.includes(f.id) ||
                  f.title.toLowerCase().includes(q.toLowerCase())
              )
              .sort(
                (a, b) =>
                  Number(config.forms.includes(b.id)) -
                  Number(config.forms.includes(a.id))
              )
              .map((f) => (
                <Check
                  key={f.id}
                  value={config.forms.includes(f.id)}
                  set={() => patch({ forms: toggle(config.forms, f.id) })}
                >
                  {f.title} · {f.date}
                </Check>
              ))}
            {!forms.length && (
              <Hint>
                {data
                  ? 'Create a form in Absensi Generus first.'
                  : 'Loading forms…'}
              </Hint>
            )}
          </div>
        )}
        {config.fgd &&
          config.forms.length > 0 &&
          !forms.some(
            (f) =>
              config.forms.includes(f.id) &&
              f.allowed_categories?.includes('APR')
          ) && <Hint>Selected forms do not include APR.</Hint>}
      </fieldset>
      <fieldset className='flex flex-wrap gap-x-5'>
        <legend className='font-medium'>Event features</legend>
        {(['fgd', 'games', 'wheel'] as const).map((k) => (
          <Check key={k} value={config[k]} set={(v) => patch({ [k]: v })}>
            {{ fgd: 'FGD', games: 'Games', wheel: 'Prize draw' }[k]}
          </Check>
        ))}
      </fieldset>
      {config.fgd && config.games && (
        <Check
          value={!!config.simultaneous}
          set={(v) => patch({ simultaneous: v })}
        >
          FGD and Games run at the same time (separate PICs)
        </Check>
      )}
      {template && (
        <fieldset>
          <legend>Copy group and prize settings</legend>
          <Check value={copyPrizes} set={prizes}>
            Prizes without draw results
          </Check>
          <Check value={copyStaff} set={staff}>
            Active committee without PIC assignments
          </Check>
        </fieldset>
      )}
      {config.wheel && (
        <>
          <label className='grid gap-1'>
            Win limit {locked ? '(locked)' : ''}
            <Pick
              disabled={locked}
              value={config.policy}
              onChange={(e) =>
                patch({ policy: e.target.value as Config['policy'] })
              }
            >
              {Object.entries(policies)
                .filter(
                  ([key]) => key !== 'session' || config.policy === 'session'
                )
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </Pick>
          </label>
          <details>
            <summary className='cursor-pointer font-medium'>
              Wheel display and sound
            </summary>
            <div className='grid sm:grid-cols-2'>
              {switches.map(([k, l]) => (
                <Check
                  key={k}
                  value={config.visual[k]}
                  set={(v) => patch({ visual: { ...config.visual, [k]: v } })}
                >
                  {l}
                </Check>
              ))}
            </div>
            <label>
              Spin duration (seconds)
              <Input
                type='number'
                min={2}
                max={30}
                value={config.visual.seconds}
                onChange={(e) =>
                  patch({
                    visual: {
                      ...config.visual,
                      seconds: Number(e.target.value),
                    },
                  })
                }
              />
            </label>
          </details>
        </>
      )}
      {stale && (
        <div role='alert'>
          Settings changed elsewhere. Refresh before saving.{' '}
          <Button
            type='button'
            variant='outline'
            onClick={() => {
              reset(src?.config)
              set(initial(src))
            }}
          >
            Load latest settings
          </Button>
        </div>
      )}
      <Button disabled={stale || saving || !config.forms.length} type='submit'>
        {src ? 'Save settings' : 'Create event'}
      </Button>
    </form>
  )
}
export function Settings({ event, run, readonly }: Panel) {
  return (
    <div className='space-y-6'>
      {!readonly && (
        <ConfigForm
          src={event}
          locked={event.draws.length > 0}
          save={(c) =>
            run(
              'save',
              c,
              'Save changes? Updating source forms will refresh published groups.'
            )
          }
        />
      )}
      <div className='flex gap-3'>
        {event.status === 'open' && (
          <Button
            variant='outline'
            onClick={() =>
              run(
                'status',
                { status: 'done' },
                'End this event and revoke all links?'
              )
            }
          >
            End event
          </Button>
        )}
        {event.status === 'done' && (
          <>
            <Button
              onClick={() =>
                run(
                  'status',
                  { status: 'open' },
                  'Reopen and sync with current attendance?'
                )
              }
            >
              Reopen
            </Button>
            <Button
              variant='outline'
              onClick={() =>
                run(
                  'status',
                  { status: 'archive' },
                  'Archive this event permanently as read-only history?'
                )
              }
            >
              Archive
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
