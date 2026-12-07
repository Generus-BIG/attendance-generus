import { useId, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useSaveMetricMonth } from '../../hooks/use-lupg-queries'
import { ATTENDANCE_CATEGORIES } from '../../matrix/attendance-metrics'
import {
  formatMonthLabel,
  isReportMonthAvailable,
} from '../../utils/month-utils'
import { type ReviewAutosave } from './autosave'
import { type AttendanceSection, reviewMetricCode } from './model'
import { SaveFeedback } from './save-feedback'
import { type ReviewGroup } from './use-report-review'

export function AttendanceReview({
  groups,
  month,
  section,
  editing,
  queue,
  selectedGroup,
}: {
  groups: ReviewGroup[]
  month: string
  section: AttendanceSection
  editing: boolean
  queue: ReviewAutosave
  selectedGroup?: string
}) {
  const title = section === 'kehadiran' ? 'Kehadiran' : 'Piket LUPG'
  return (
    <div className='space-y-3'>
      <div>
        <h2 className='text-lg font-semibold'>{title}</h2>
        <p className='text-sm text-muted-foreground'>
          {formatMonthLabel(month)}
        </p>
      </div>
      <div className='min-w-0 rounded-lg border'>
        <Table
          className='min-w-[47rem] table-fixed'
          aria-label={`${title} per kelompok`}
        >
          <TableHeader className='bg-muted/60'>
            <TableRow>
              <TableHead
                scope='col'
                className='sticky start-0 z-10 w-32 bg-muted ps-4'
              >
                Kategori
              </TableHead>
              {groups.map((group) => (
                <TableHead
                  key={group.id}
                  scope='col'
                  className='min-w-28'
                  data-selected-group={selectedGroup === group.id || undefined}
                >
                  {group.name}
                  {group.report?.locked && (
                    <span className='ms-1 text-xs text-muted-foreground'>
                      Terkunci
                    </span>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ATTENDANCE_CATEGORIES.map(({ code, label }) => (
              <TableRow key={code}>
                <th
                  scope='row'
                  className='sticky start-0 z-10 bg-background p-2 ps-4 text-start font-medium'
                >
                  {label}
                </th>
                {groups.map((group) => {
                  const metricCode = reviewMetricCode[section](code)
                  const value = group.metrics.get(metricCode)
                  return (
                    <TableCell
                      key={group.id}
                      className={cn(
                        'align-top',
                        selectedGroup === group.id && 'bg-muted/70'
                      )}
                    >
                      {editing &&
                      group.report &&
                      !group.report.locked &&
                      isReportMonthAvailable(month) ? (
                        <AttendanceInput
                          key={`${month}:${metricCode}`}
                          groupId={group.id}
                          month={month}
                          metricCode={metricCode}
                          value={value}
                          label={`${title} ${label} ${group.name}`}
                          queue={queue}
                        />
                      ) : (
                        <span
                          className={cn(
                            'tabular-nums',
                            value === undefined && 'text-muted-foreground'
                          )}
                        >
                          {value === undefined
                            ? 'Belum diisi'
                            : `${value.toLocaleString('id-ID')}%`}
                        </span>
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function AttendanceInput({
  groupId,
  month,
  metricCode,
  value,
  label,
  queue,
}: {
  groupId: string
  month: string
  metricCode: string
  value?: number
  label: string
  queue: ReviewAutosave
}) {
  const scope = `${groupId}:${month}:${metricCode}`
  const id = useId()
  const getEntry = () => queue.getSnapshot().get(scope)
  const entry = useSyncExternalStore(queue.subscribe, getEntry, getEntry)
  const { mutateAsync } = useSaveMetricMonth(groupId, month)
  const draft = entry?.status !== 'saved' ? entry?.values[0] : undefined

  function change(raw: string) {
    const text = raw.trim()
    const result = text === '' ? null : Number(text.replace(',', '.'))
    const invalid =
      result !== null &&
      (!/^\d+(?:[.,]\d+)?$/.test(text) || result < 0 || result > 100)
    queue.edit(
      scope,
      [raw],
      async () => {
        await mutateAsync({
          kelompok_id: groupId,
          month,
          metric_code: metricCode,
          current_value: result,
        })
      },
      {
        validation: invalid ? 'Masukkan angka 0–100.' : undefined,
        matchesSaved: !invalid && (value ?? null) === result,
      }
    )
  }

  return (
    <div className='space-y-1'>
      <div className='flex items-center gap-1.5'>
        <Input
          value={draft ?? value ?? ''}
          aria-label={label}
          aria-describedby={entry ? id : undefined}
          aria-invalid={entry?.status === 'invalid'}
          inputMode='decimal'
          className='h-9 min-w-0 tabular-nums max-md:h-11'
          onChange={(event) => change(event.target.value)}
          onBlur={() => void queue.flush(scope)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void queue.flush(scope)
          }}
        />
        <span className='text-xs text-muted-foreground' aria-hidden='true'>
          %
        </span>
      </div>
      <SaveFeedback entry={entry} queue={queue} scope={scope} id={id} />
    </div>
  )
}
