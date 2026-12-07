import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { type Role } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  type MonthlyReportRow,
  type ProgramDefinitionRow,
  type ProgramReportRow,
} from '../../types'
import {
  allMonthKeysForYear,
  isMonthEditable,
  monthNameFromKey,
} from '../utils/editability'
import { getTurbaProgressByMonth, TURBA_GPN } from '../utils/turba-progress'
import { ProgramEditableRow } from './program-editable-row'

function notesHeaderLabel(programCode: string): string {
  if (programCode === 'SHOLAT_ACR') return 'Keterangan'
  return 'Hasil Temuan'
}

const HEAD =
  'bg-background text-foreground text-[0.6875rem] font-semibold tracking-[0.12em] uppercase border-b'

interface Props {
  program: ProgramDefinitionRow
  kelompokId: string
  year: number
  currentMonthKey: string
  monthlyReports: MonthlyReportRow[]
  programReports: ProgramReportRow[]
  userRole: Role
  userOwnsKelompok: boolean
}

export function ProgramMonthlyBody({
  program,
  kelompokId,
  year,
  currentMonthKey,
  monthlyReports,
  programReports,
  userRole,
  userOwnsKelompok,
}: Props) {
  const monthKeys = useMemo(() => allMonthKeysForYear(year), [year])

  const { pastAndCurrent, future } = useMemo(() => {
    const past: string[] = []
    const fut: string[] = []
    for (const mk of monthKeys) {
      if (mk <= currentMonthKey) past.push(mk)
      else fut.push(mk)
    }
    return { pastAndCurrent: past, future: fut }
  }, [monthKeys, currentMonthKey])

  const [showFuture, setShowFuture] = useState(
    () => !monthKeys.some((mk) => mk <= currentMonthKey)
  )

  const reportByMonthKey = useMemo(() => {
    const m = new Map<string, MonthlyReportRow>()
    for (const r of monthlyReports) m.set(r.month.slice(0, 7), r)
    return m
  }, [monthlyReports])

  const programRowByReportId = useMemo(() => {
    const m = new Map<string, ProgramReportRow>()
    for (const r of programReports) {
      if (r.program_code === program.code) {
        m.set(r.monthly_report_id, r)
      }
    }
    return m
  }, [programReports, program.code])

  const isTurba = program.code === TURBA_GPN
  const turbaProgressByMonth = useMemo(
    () =>
      isTurba
        ? getTurbaProgressByMonth(year, reportByMonthKey, programRowByReportId)
        : undefined,
    [isTurba, year, reportByMonthKey, programRowByReportId]
  )

  const renderMonth = (monthKey: string, layout: 'row' | 'card') => {
    const report = reportByMonthKey.get(monthKey)
    const row = report ? programRowByReportId.get(report.id) : undefined
    const progress = turbaProgressByMonth?.get(monthKey)
    const editability = isMonthEditable(
      monthKey,
      currentMonthKey,
      report,
      userRole,
      userOwnsKelompok
    )

    return (
      <ProgramEditableRow
        key={`${kelompokId}:${monthKey}`}
        rowLabel={monthNameFromKey(monthKey)}
        kelompokId={kelompokId}
        monthKey={monthKey}
        programCode={program.code}
        existing={row}
        editability={editability}
        layout={layout}
        turbaProgress={
          progress && monthKey > currentMonthKey && !row ? null : progress
        }
      />
    )
  }

  return (
    <div className='flex flex-col gap-3'>
      {/* Mobile: stacked cards */}
      <div className='flex flex-col gap-2 md:hidden'>
        {pastAndCurrent.map((monthKey) => renderMonth(monthKey, 'card'))}
        {future.length > 0 && (
          <button
            type='button'
            onClick={() => setShowFuture((v) => !v)}
            aria-expanded={showFuture}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-md border border-dashed py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              isTurba && 'min-h-11'
            )}
          >
            <ChevronRight
              className={cn(
                'h-3 w-3 transition-transform motion-reduce:transition-none',
                showFuture && 'rotate-90'
              )}
            />
            {showFuture
              ? `Sembunyikan ${future.length} bulan mendatang`
              : `Tampilkan ${future.length} bulan mendatang`}
          </button>
        )}
        {showFuture && future.map((monthKey) => renderMonth(monthKey, 'card'))}
      </div>

      {/* Desktop: full table */}
      <div className='hidden overflow-x-auto md:block'>
        <Table
          className={cn(
            'border-separate border-spacing-0 overflow-hidden rounded-lg border tabular-nums [&_td:not(:last-child)]:border-r [&_th:not(:last-child)]:border-r',
            isTurba ? 'min-w-[44rem] table-fixed' : 'min-w-[52rem]'
          )}
        >
          <TableHeader>
            <TableRow>
              <TableHead className={cn(HEAD, isTurba ? 'w-32' : 'w-36')}>
                Bulan
              </TableHead>
              <TableHead
                className={cn(HEAD, 'text-right', isTurba ? 'w-24' : 'w-32')}
              >
                Sensus
              </TableHead>
              <TableHead
                className={cn(HEAD, 'text-right', isTurba ? 'w-24' : 'w-32')}
              >
                Realisasi
              </TableHead>
              <TableHead
                className={cn(HEAD, 'text-right', isTurba ? 'w-20' : 'w-28')}
              >
                Capaian
              </TableHead>
              {isTurba && (
                <TableHead className={cn(HEAD, 'w-28 text-right')}>
                  Persentase
                </TableHead>
              )}
              <TableHead className={cn(HEAD, !isTurba && 'min-w-72')}>
                {notesHeaderLabel(program.code)}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className='[&_tr:last-child_td]:border-b-0'>
            {pastAndCurrent.map((monthKey) => renderMonth(monthKey, 'row'))}

            {future.length > 0 && (
              <TableRow className='hover:bg-transparent'>
                <TableCell colSpan={isTurba ? 6 : 5} className='border-b p-0'>
                  <button
                    type='button'
                    onClick={() => setShowFuture((v) => !v)}
                    aria-expanded={showFuture}
                    aria-controls={`future-rows-${program.code}`}
                    className='flex w-full items-center justify-center gap-2 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                  >
                    <ChevronRight
                      className={cn(
                        'h-3 w-3 transition-transform motion-reduce:transition-none',
                        showFuture && 'rotate-90'
                      )}
                    />
                    {showFuture
                      ? `Sembunyikan ${future.length} bulan mendatang`
                      : `Tampilkan ${future.length} bulan mendatang`}
                  </button>
                </TableCell>
              </TableRow>
            )}

            {showFuture &&
              future.map((monthKey) => renderMonth(monthKey, 'row'))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

/** Thin wrapper that retains the old Card shell for any legacy caller. */
export function ProgramMonthlyCard(props: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{props.program.name}</CardTitle>
        <CardDescription>
          {props.program.denominator_label} → {props.program.count_label}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ProgramMonthlyBody {...props} />
      </CardContent>
    </Card>
  )
}
