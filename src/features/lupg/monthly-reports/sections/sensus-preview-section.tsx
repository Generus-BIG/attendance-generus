import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  CATEGORY_CODES,
  CATEGORY_LABELS,
  DERIVED_SENSUS_CATEGORIES,
  type CategoryCode,
} from '../../constants'
import {
  useDerivedGpnSensus,
  useSensus,
  useSensusSnapshots,
  useUpsertSensusCellForReport,
} from '../../hooks/use-lupg-queries'
import { type MonthlyReportRow, type SensusGender } from '../../types'
import { SectionHeading } from '../components/section-heading'

interface Props {
  report: MonthlyReportRow
  readOnly?: boolean
  variant?: 'report' | 'review'
}

export function SensusPreviewSection({
  report,
  readOnly = false,
  variant = 'report',
}: Props) {
  const isReview = variant === 'review'
  const isSubmitted = report.status === 'submitted'
  const { data: masterRows = [] } = useSensus(
    isSubmitted ? undefined : report.kelompok_id
  )
  const { data: derivedRows = [] } = useDerivedGpnSensus(
    isSubmitted ? undefined : report.kelompok_id
  )
  const { data: snapshotRows = [] } = useSensusSnapshots(
    isSubmitted ? report.id : undefined
  )
  const rows = isSubmitted ? snapshotRows : masterRows
  const byCell = useMemo(
    () =>
      Object.fromEntries(
        rows.map((row) => [`${row.category_code}_${row.gender}`, row.count])
      ),
    [rows]
  )
  const derivedByCell = useMemo(
    () =>
      Object.fromEntries(
        derivedRows.map((row) => [
          `${row.category_code}_${row.gender}`,
          row.count,
        ])
      ),
    [derivedRows]
  )

  const cells = CATEGORY_CODES.flatMap((code) =>
    (['L', 'P'] as const).map((gender) => ({
      code,
      gender,
      count:
        !isSubmitted && DERIVED_SENSUS_CATEGORIES.has(code)
          ? (derivedByCell[`${code}_${gender}`] ?? 0)
          : (byCell[`${code}_${gender}`] ?? 0),
    }))
  )
  const totalL = cells
    .filter((cell) => cell.gender === 'L')
    .reduce((sum, cell) => sum + cell.count, 0)
  const totalP = cells
    .filter((cell) => cell.gender === 'P')
    .reduce((sum, cell) => sum + cell.count, 0)

  return (
    <section
      id='section-sensus'
      className='flex scroll-mt-24 flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-sm sm:p-6'
    >
      <SectionHeading
        kicker='Sensus Generus'
        description={
          isReview
            ? undefined
            : isSubmitted
              ? 'Snapshot sensus saat laporan disubmit.'
              : 'Isi kategori manual di sini; perubahan langsung tersinkron ke Sensus Generus.'
        }
        action={
          <Button asChild variant='outline' size='sm' className='w-full'>
            <Link to='/admin/participants'>
              <Users className='size-4' aria-hidden='true' />
              Manage Sensus
            </Link>
          </Button>
        }
      />
      <div className='overflow-x-auto'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kategori</TableHead>
              <TableHead className='text-right'>L</TableHead>
              <TableHead className='text-right'>P</TableHead>
              <TableHead className='text-right'>Jumlah</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {CATEGORY_CODES.map((code) => {
              const l =
                cells.find((cell) => cell.code === code && cell.gender === 'L')
                  ?.count ?? 0
              const p =
                cells.find((cell) => cell.code === code && cell.gender === 'P')
                  ?.count ?? 0
              const isDerived = DERIVED_SENSUS_CATEGORIES.has(code)
              const recordedL = isReview && !isDerived ? byCell[`${code}_L`] : l
              const recordedP = isReview && !isDerived ? byCell[`${code}_P`] : p
              return (
                <TableRow key={code}>
                  <TableCell className='font-medium'>
                    {CATEGORY_LABELS[code]}
                  </TableCell>
                  <TableCell className='text-right'>
                    {readOnly || isSubmitted || isDerived ? (
                      <span
                        className={
                          isDerived
                            ? 'text-muted-foreground tabular-nums'
                            : 'tabular-nums'
                        }
                      >
                        {recordedL ?? '—'}
                      </span>
                    ) : (
                      <SensusInput
                        key={recordedL ?? 'empty'}
                        monthlyReportId={report.id}
                        code={code}
                        gender='L'
                        initial={recordedL}
                      />
                    )}
                  </TableCell>
                  <TableCell className='text-right'>
                    {readOnly || isSubmitted || isDerived ? (
                      <span
                        className={
                          isDerived
                            ? 'text-muted-foreground tabular-nums'
                            : 'tabular-nums'
                        }
                      >
                        {recordedP ?? '—'}
                      </span>
                    ) : (
                      <SensusInput
                        key={recordedP ?? 'empty'}
                        monthlyReportId={report.id}
                        code={code}
                        gender='P'
                        initial={recordedP}
                      />
                    )}
                  </TableCell>
                  <TableCell
                    className={
                      isDerived
                        ? 'text-right font-medium text-muted-foreground tabular-nums'
                        : 'text-right font-medium tabular-nums'
                    }
                  >
                    {l + p}
                  </TableCell>
                </TableRow>
              )
            })}
            <TableRow className='border-t-2 font-semibold'>
              <TableCell>Total</TableCell>
              <TableCell className='text-right tabular-nums'>
                {totalL}
              </TableCell>
              <TableCell className='text-right tabular-nums'>
                {totalP}
              </TableCell>
              <TableCell className='text-right tabular-nums'>
                {totalL + totalP}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      {!isReview && !isSubmitted && cells.every((cell) => cell.count === 0) && (
        <div className='flex items-start gap-2 rounded-md border border-dashed p-4 text-sm text-muted-foreground'>
          <AlertTriangle className='mt-0.5 size-4 shrink-0 text-yellow-500' />
          Isi angka sensus manual untuk mulai.
        </div>
      )}
    </section>
  )
}

function SensusInput({
  monthlyReportId,
  code,
  gender,
  initial,
}: {
  monthlyReportId: string
  code: CategoryCode
  gender: SensusGender
  initial: number | undefined
}) {
  const [value, setValue] = useState(() => initial?.toString() ?? '')
  const upsert = useUpsertSensusCellForReport()

  const save = () => {
    if (initial === undefined && value.trim() === '') return
    const count = Number(value)
    if (!Number.isInteger(count) || count < 0) {
      setValue(initial?.toString() ?? '')
      return
    }
    if (count === initial) return
    upsert.mutate(
      { monthlyReportId, category_code: code, gender, count },
      {
        onError: (error: unknown) => {
          toast.error(
            error instanceof Error ? error.message : 'Gagal menyimpan'
          )
          setValue(initial?.toString() ?? '')
        },
      }
    )
  }

  return (
    <Input
      className='ml-auto w-20 text-right tabular-nums'
      inputMode='numeric'
      min={0}
      onBlur={save}
      onChange={(event) => setValue(event.target.value)}
      type='number'
      value={value}
    />
  )
}
