import { useId, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useSaveProgramMonthFields } from '../../hooks/use-lupg-queries'
import { parseNikahClusterExtras } from '../../programs/types'
import {
  getTurbaProgressByMonth,
  TURBA_GPN,
} from '../../programs/utils/turba-progress'
import { type ProgramDefinitionRow, type ProgramReportRow } from '../../types'
import {
  formatMonthLabel,
  isReportMonthAvailable,
  shiftMonth,
} from '../../utils/month-utils'
import { type ReviewAutosave } from './autosave'
import { getProgramPeriod } from './model'
import { SaveFeedback } from './save-feedback'
import { type ReviewGroup } from './use-report-review'

const NIKAH_JM = 'NIKAH_JM'

export function ProgramReview({
  groups,
  programs,
  month,
  selectedProgram,
  onProgramChange,
  editing,
  queue,
  selectedGroup,
  onCreate,
  createPending,
}: {
  groups: ReviewGroup[]
  programs: ProgramDefinitionRow[]
  month: string
  selectedProgram?: string
  onProgramChange: (programCode: string) => void
  editing: boolean
  queue: ReviewAutosave
  selectedGroup?: string
  onCreate: (groupId: string, month: string) => void
  createPending: boolean
}) {
  const program =
    programs.find(({ code }) => code === selectedProgram) ?? programs[0]
  if (!program)
    return (
      <p className='rounded-lg border p-5 text-sm text-muted-foreground'>
        Belum ada program aktif.
      </p>
    )

  const isNikah = program.code === NIKAH_JM
  const period = getProgramPeriod(month, program)
  const periodLabel = period.quarter
    ? `Q${period.quarter} · ${formatMonthLabel(period.month)} – ${formatMonthLabel(shiftMonth(period.month, 2))}`
    : formatMonthLabel(period.month)
  const numbers = isNikah
    ? [program.denominator_label, 'Belum Siap', 'Siap', 'Menikah']
    : [program.denominator_label, program.count_label]

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h2 className='text-lg font-semibold'>Program Tracker</h2>
          <p className='text-sm text-muted-foreground'>{periodLabel}</p>
        </div>
        <Select value={program.code} onValueChange={onProgramChange}>
          <SelectTrigger aria-label='Program' className='w-full sm:w-64'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {programs.map((item) => (
              <SelectItem key={item.code} value={item.code}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className='min-w-0 rounded-lg border'>
        <Table
          className={cn('min-w-[42rem]', isNikah && 'min-w-[55rem]')}
          aria-label={`${program.name} per kelompok`}
        >
          <TableHeader className='bg-muted/60'>
            <TableRow>
              <TableHead
                scope='col'
                className='sticky start-0 z-10 w-32 bg-muted ps-4'
              >
                Kelompok
              </TableHead>
              {numbers.map((label) => (
                <TableHead key={label} scope='col' className='w-28'>
                  {label}
                </TableHead>
              ))}
              <TableHead scope='col' className='w-24'>
                Capaian
              </TableHead>
              <TableHead scope='col' className='w-72'>
                {['SHOLAT_ACR', 'GMKM', NIKAH_JM].includes(program.code)
                  ? 'Keterangan'
                  : 'Hasil Temuan'}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <ProgramRow
                key={`${group.id}:${period.month}:${program.code}`}
                group={group}
                program={program}
                period={period.month}
                focus={group.id === selectedGroup}
                labels={numbers}
                editing={editing}
                queue={queue}
                onCreate={() => onCreate(group.id, period.month)}
                createPending={createPending}
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function ProgramRow({
  group,
  program,
  period,
  labels,
  focus,
  editing,
  queue,
  onCreate,
  createPending,
}: {
  group: ReviewGroup
  program: ProgramDefinitionRow
  period: string
  labels: string[]
  focus: boolean
  editing: boolean
  queue: ReviewAutosave
  onCreate: () => void
  createPending: boolean
}) {
  const scope = `${group.id}:${period}:program:${program.code}`
  const id = useId()
  const getEntry = () => queue.getSnapshot().get(scope)
  const entry = useSyncExternalStore(queue.subscribe, getEntry, getEntry)
  const { mutateAsync } = useSaveProgramMonthFields(scope)
  const parent = group.reportsByMonth.get(period)
  const saved = group.programsByMonth.get(period)?.get(program.code)
  const isTurba =
    program.code === TURBA_GPN && program.reporting_style !== 'quarterly'
  const isNikah = program.code === NIKAH_JM
  const turba = isTurba
    ? getTurbaProgressByMonth(
        Number(period.slice(0, 4)),
        group.reportsByMonth,
        new Map(
          [...group.reportsByMonth].flatMap(([month, report]) => {
            const row = group.programsByMonth.get(month)?.get(program.code)
            return row ? [[report.id, row] as const] : []
          })
        )
      ).get(period)
    : undefined
  const original = programValues(saved, isNikah, isTurba)
  const values = (entry?.status !== 'saved' && entry?.values) || original
  const notesIndex = labels.length
  const editable =
    editing && parent && !parent.locked && isReportMonthAvailable(period)

  function change(index: number, value: string) {
    const next = [...values]
    next[index] = value
    const changed = [
      ...new Set([
        ...(entry?.status === 'saved' ? [] : (entry?.changed ?? [])),
        index,
      ]),
    ]
    const inputs = next.slice(0, notesIndex).map((v) => v.trim())
    const counts = inputs.map(Number)
    const denominator =
      counts[0] || (isTurba ? turba?.previousSensus : undefined) || 0
    const realizations = counts.slice(1)
    const invalid = inputs.some(
      (text, i) => !/^\d*$/.test(text) || counts[i] > 2147483647
    )
    const incomplete = inputs.some(
      (text, i) => !text && (i !== 0 || !isTurba || denominator === 0)
    )
    const editsNumbers = changed.some((field) => field < notesIndex)
    const overflow = realizations.reduce((sum, n) => sum + n, 0) > denominator
    const validation = invalid
      ? 'Gunakan bilangan bulat minimal 0.'
      : incomplete && (editsNumbers || !saved)
        ? 'Lengkapi angka atau isi 0.'
        : overflow && editsNumbers
          ? 'Jumlah realisasi tidak boleh melebihi sensus.'
          : undefined
    const countIndex = notesIndex - 1

    queue.edit(
      scope,
      next,
      async (dirty) => {
        await mutateAsync({
          kelompok_id: group.id,
          month: period,
          program_code: program.code,
          inheritedDenominator: isTurba
            ? (turba?.previousSensus ?? undefined)
            : undefined,
          changes: {
            ...(dirty.includes(0) ? { denominator } : {}),
            ...(dirty.includes(countIndex)
              ? { count_this_month: counts[countIndex] }
              : {}),
            ...(isNikah && dirty.some((i) => i > 0 && i < notesIndex)
              ? {
                  extras: {
                    ...(dirty.includes(1) ? { not_ready: counts[1] } : {}),
                    ...(dirty.includes(2) ? { ready: counts[2] } : {}),
                    ...(dirty.includes(3) ? { married: counts[3] } : {}),
                  },
                }
              : {}),
            ...(dirty.includes(notesIndex) ? { notes: next[notesIndex] } : {}),
          },
        })
      },
      {
        validation,
        matchesSaved:
          next.length === original.length &&
          next.every((v, i) => v === original[i]),
        changed,
      }
    )
  }

  const pct = isTurba
    ? turba?.percentage
    : saved && saved.denominator > 0
      ? (saved.count_this_month / saved.denominator) * 100
      : null
  const status = parent?.locked
    ? 'Terkunci'
    : parent
      ? undefined
      : 'Laporan belum dibuat'

  return (
    <TableRow
      className={cn(focus && 'bg-muted/70')}
      data-selected-group={focus || undefined}
    >
      <th
        scope='row'
        className='sticky start-0 z-10 bg-background p-2 ps-4 text-start align-top font-medium'
      >
        {group.name}
        {status && (
          <p className='mt-1 max-w-28 text-xs font-normal whitespace-normal text-muted-foreground'>
            {status}
          </p>
        )}
        {editing && !parent && isReportMonthAvailable(period) && (
          <Button
            type='button'
            variant='link'
            size='sm'
            className='h-auto px-0 text-xs text-foreground'
            aria-label={`Buat laporan ${group.name} ${formatMonthLabel(period)}`}
            disabled={createPending}
            onClick={onCreate}
          >
            Buat laporan
          </Button>
        )}
      </th>
      {labels.map((label, index) => (
        <TableCell key={label} className='align-top tabular-nums'>
          {editable ? (
            <Input
              value={values[index]}
              placeholder={
                index === 0 && isTurba
                  ? turba?.previousSensus?.toString()
                  : undefined
              }
              inputMode='numeric'
              aria-label={`${label} ${group.name}`}
              aria-describedby={entry ? id : undefined}
              aria-invalid={entry?.status === 'invalid'}
              className='h-9 max-md:h-11'
              onChange={(event) => change(index, event.target.value)}
              onBlur={() => void queue.flush(scope)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void queue.flush(scope)
              }}
            />
          ) : (
            original[index] ||
            (index === 0 && isTurba ? turba?.sensus : null) ||
            '—'
          )}
        </TableCell>
      ))}
      <TableCell className='align-top tabular-nums'>
        {pct == null
          ? '—'
          : `${pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`}
      </TableCell>
      <TableCell className='align-top'>
        {editable ? (
          <div className='space-y-1'>
            <Textarea
              value={values[notesIndex]}
              aria-label={`Keterangan ${group.name}`}
              aria-describedby={entry ? id : undefined}
              className='min-h-10 resize-y'
              onChange={(event) => change(notesIndex, event.target.value)}
              onBlur={() => void queue.flush(scope)}
            />
            <SaveFeedback entry={entry} queue={queue} scope={scope} id={id} />
          </div>
        ) : (
          <p className='max-w-80 text-sm wrap-break-word whitespace-pre-wrap text-muted-foreground'>
            {saved?.notes || (saved ? '—' : 'Belum diisi')}
          </p>
        )}
      </TableCell>
    </TableRow>
  )
}

function programValues(
  row: ProgramReportRow | undefined,
  isNikah: boolean,
  isTurba: boolean
) {
  const denominator =
    isTurba && row?.denominator === 0 ? '' : (row?.denominator.toString() ?? '')
  const notes = row?.notes ?? ''
  if (!isNikah)
    return [denominator, row?.count_this_month.toString() ?? '', notes]
  if (!row) return [denominator, '', '', '', notes]
  const extras = parseNikahClusterExtras(row.extras)
  return [
    denominator,
    extras.not_ready.toString(),
    extras.ready.toString(),
    extras.married.toString(),
    notes,
  ]
}
