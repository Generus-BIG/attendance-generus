import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronsLeftRight, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { type Role } from '@/lib/rbac'
import { supabase } from '@/lib/supabase'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  useSaveMetricMonth,
  useYearlyMatrixData,
} from '../../hooks/use-lupg-queries'
import {
  allMonthKeysForYear,
  isMonthEditable,
  monthNameFromKey,
} from '../../programs/utils/editability'
import { type MetricReportRow, type MonthlyReportRow } from '../../types'
import { currentMonthKey } from '../../utils/month-utils'
import { SectionHeading } from '../components/section-heading'

const CATEGORIES = [
  { code: 'ACR', label: 'ACR' },
  { code: 'APR', label: 'APR' },
  { code: 'AR', label: 'AR' },
  { code: 'GPN_A', label: 'GPN A' },
  { code: 'GPN_B', label: 'GPN B' },
] as const

const attendanceMetricCode = (cat: string) => `ATT_PCT_${cat}`
const piketMetricCode = (cat: string) => `ATT_PCT_PIKET_${cat}`

type MatrixView = 'kehadiran' | 'piket'

interface Props {
  report: MonthlyReportRow
  readOnly?: boolean
}

export function AttendanceMatrixSection({ report, readOnly = false }: Props) {
  const role = useAuthStore((s) => s.auth.role)
  const kelompok = useAuthStore((s) => s.auth.kelompok)
  const typedRole = role as Role
  const isTeamManager = typedRole === 'team_manager'
  const [view, setView] = useState<MatrixView>('kehadiran')
  const [showPiketReminder, setShowPiketReminder] = useState(false)
  const remindedRef = useRef(false)
  const attendanceInitializedRef = useRef(false)
  const completedAttendanceRef = useRef(new Set<string>())
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  const year = parseInt(report.month.slice(0, 4), 10)
  const kelompokId = report.kelompok_id
  const monthKeys = useMemo(() => allMonthKeysForYear(year), [year])
  const current = currentMonthKey()

  const { data, isLoading } = useYearlyMatrixData(kelompokId, year)

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container || isLoading) return
    const relevantMonth = report.month.slice(0, 7)
    const monthHeader = container.querySelector<HTMLElement>(
      `[data-month-key="${relevantMonth}"]`
    )
    if (!monthHeader) return
    container.scrollLeft = Math.max(
      0,
      monthHeader.offsetLeft -
        container.clientWidth / 2 +
        monthHeader.clientWidth / 2
    )
  }, [isLoading, report.month, view])

  const { data: kelompokOptions = [] } = useQuery({
    queryKey: ['lookup_values', 'GROUP'],
    queryFn: async () => {
      const { data: lv, error } = await supabase
        .from('lookup_values')
        .select('id, value')
        .eq('type', 'GROUP')
        .order('value')
      if (error) throw error
      return lv as { id: string; value: string }[]
    },
  })

  const userOwnsKelompok = useMemo(() => {
    if (!isTeamManager) return true
    return kelompokOptions.some(
      (o) => o.id === kelompokId && o.value === kelompok
    )
  }, [isTeamManager, kelompok, kelompokOptions, kelompokId])

  const reportByMonthKey = useMemo(() => {
    const m = new Map<string, MonthlyReportRow>()
    for (const r of data?.monthlyReports ?? []) {
      m.set(r.month.slice(0, 7), r)
    }
    return m
  }, [data])

  const metricByKey = useMemo(() => {
    const m = new Map<string, MetricReportRow>()
    for (const r of data?.metricReports ?? []) {
      m.set(`${r.monthly_report_id}__${r.metric_code}`, r)
    }
    return m
  }, [data])

  useEffect(() => {
    if (isLoading || attendanceInitializedRef.current) return
    const currentReport = reportByMonthKey.get(report.month.slice(0, 7))
    completedAttendanceRef.current = new Set(
      currentReport
        ? CATEGORIES.map((category) =>
            attendanceMetricCode(category.code)
          ).filter((code) => metricByKey.has(`${currentReport.id}__${code}`))
        : []
    )
    attendanceInitializedRef.current = true
  }, [isLoading, metricByKey, report.month, reportByMonthKey])

  const handleSaved: OnMetricSaved = (monthKey, metricCode, value) => {
    if (
      monthKey !== report.month.slice(0, 7) ||
      metricCode.startsWith('ATT_PCT_PIKET_')
    ) {
      return
    }
    const completed = completedAttendanceRef.current
    if (value === null) {
      completed.delete(metricCode)
      return
    }
    const before = completed.size
    completed.add(metricCode)
    if (
      before < CATEGORIES.length &&
      completed.size === CATEGORIES.length &&
      !remindedRef.current
    ) {
      remindedRef.current = true
      setShowPiketReminder(true)
    }
  }

  return (
    <section
      id='section-attendance'
      className='flex scroll-mt-24 flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-sm sm:p-6'
    >
      <SectionHeading
        kicker='Kehadiran'
        title='Persentase Berdasarkan Kategori'
        description='Kehadiran Generus dan Piket LUPG per bulan. Switch ke tab Piket LUPG untuk mengisi persentase kehadiran jadwal piket.'
        action={
          <div className='flex flex-wrap gap-2'>
            <Button
              variant={view === 'kehadiran' ? 'default' : 'outline'}
              size='sm'
              onClick={() => setView('kehadiran')}
            >
              Kehadiran
            </Button>
            <Button
              variant={view === 'piket' ? 'default' : 'outline'}
              size='sm'
              onClick={() => setView('piket')}
            >
              Piket LUPG
            </Button>
          </div>
        }
      />
      <div>
        {isLoading ? (
          <div className='py-8 text-center text-muted-foreground'>
            Memuat...
          </div>
        ) : (
          <div className='flex flex-col gap-2'>
            <div className='flex items-center gap-1 text-xs text-muted-foreground lg:hidden'>
              <ChevronsLeftRight className='size-4' />
              Geser tabel untuk melihat bulan lain
            </div>
            <div
              ref={scrollContainerRef}
              className='overflow-x-auto overscroll-x-contain scroll-smooth motion-reduce:scroll-auto'
            >
              <table className='w-full min-w-240 table-fixed text-sm'>
                <colgroup>
                  <col className='w-28' />
                  {monthKeys.map((mk) => (
                    <col key={mk} />
                  ))}
                </colgroup>
                <thead>
                  <tr className='border-b'>
                    <th className='sticky left-0 z-10 bg-background px-2 py-2 text-left font-medium shadow-[1px_0_0_var(--border)]'>
                      Kategori
                    </th>
                    {monthKeys.map((mk) => (
                      <th
                        key={mk}
                        data-month-key={mk}
                        className='px-1 py-2 text-center text-xs font-medium text-muted-foreground'
                      >
                        {monthNameFromKey(mk).slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CATEGORIES.map((cat) => (
                    <MatrixRow
                      key={cat.code}
                      category={cat}
                      monthKeys={monthKeys}
                      currentMonthKeyValue={current}
                      kelompokId={kelompokId}
                      reportByMonthKey={reportByMonthKey}
                      metricByKey={metricByKey}
                      userRole={typedRole}
                      userOwnsKelompok={userOwnsKelompok}
                      readOnly={readOnly}
                      view={view}
                      onSaved={handleSaved}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      <AlertDialog open={showPiketReminder} onOpenChange={setShowPiketReminder}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kehadiran sudah lengkap</AlertDialogTitle>
            <AlertDialogDescription>
              Lanjutkan pengisian persentase pada tab Piket LUPG.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tetap di Kehadiran</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setView('piket')
                setShowPiketReminder(false)
              }}
            >
              Lanjut ke Piket LUPG
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

type OnMetricSaved = (
  monthKey: string,
  metricCode: string,
  value: number | null
) => void

interface MatrixRowProps {
  category: (typeof CATEGORIES)[number]
  monthKeys: string[]
  currentMonthKeyValue: string
  kelompokId: string
  reportByMonthKey: Map<string, MonthlyReportRow>
  metricByKey: Map<string, MetricReportRow>
  userRole: Role
  userOwnsKelompok: boolean
  readOnly: boolean
  view: MatrixView
  onSaved: OnMetricSaved
}

function MatrixRow({
  category,
  monthKeys,
  currentMonthKeyValue,
  kelompokId,
  reportByMonthKey,
  metricByKey,
  userRole,
  userOwnsKelompok,
  readOnly,
  view,
  onSaved,
}: MatrixRowProps) {
  return (
    <tr className='border-b'>
      <td className='sticky left-0 z-10 bg-background px-2 py-1.5 font-medium shadow-[1px_0_0_var(--border)]'>
        {category.label}
      </td>
      {monthKeys.map((mk) => {
        const report = reportByMonthKey.get(mk)
        const metricCode =
          view === 'kehadiran'
            ? attendanceMetricCode(category.code)
            : piketMetricCode(category.code)
        const row = report
          ? metricByKey.get(`${report.id}__${metricCode}`)
          : undefined
        const editability = isMonthEditable(
          mk,
          currentMonthKeyValue,
          report,
          userRole,
          userOwnsKelompok
        )
        const disabled = readOnly || !editability.editable
        return (
          <td key={mk} className='px-1 py-1.5 align-middle'>
            <MatrixCell
              key={`${kelompokId}:${mk}:${metricCode}`}
              label={`${view === 'piket' ? 'Piket LUPG' : 'Kehadiran'} ${category.label} ${monthNameFromKey(mk)}`}
              kelompokId={kelompokId}
              monthKey={mk}
              metricCode={metricCode}
              existing={row}
              disabled={disabled}
              reason={editability.reason}
              showLock={disabled && !!editability.reason}
              onSaved={onSaved}
            />
          </td>
        )
      })}
    </tr>
  )
}

interface MatrixCellProps {
  label: string
  kelompokId: string
  monthKey: string
  metricCode: string
  existing: MetricReportRow | undefined
  disabled: boolean
  reason: string | undefined
  showLock: boolean
  onSaved: OnMetricSaved
}

interface PercentageDraft {
  text: string
  value: number | null | undefined
}

function readPercentage(input: HTMLInputElement): PercentageDraft['value'] {
  if (input.validity.badInput) return undefined
  if (input.value === '') return null
  const value = input.valueAsNumber
  if (!Number.isFinite(value) || value < 0 || value > 100) return undefined
  return value
}

function MatrixCell({
  label,
  kelompokId,
  monthKey,
  metricCode,
  existing,
  disabled,
  reason,
  showLock,
  onSaved,
}: MatrixCellProps) {
  const { mutateAsync, isPending } = useSaveMetricMonth(kelompokId, monthKey)
  const [draft, setDraft] = useState<PercentageDraft>()
  const submittedDraft = useRef<PercentageDraft | undefined>(undefined)
  const savedText = existing?.current_value?.toString() ?? ''

  const save = async (edit: PercentageDraft) => {
    if (
      disabled ||
      edit.value === undefined ||
      submittedDraft.current === edit
    ) {
      return
    }
    submittedDraft.current = edit
    try {
      await mutateAsync({
        kelompok_id: kelompokId,
        month: monthKey,
        metric_code: metricCode,
        current_value: edit.value,
      })
      onSaved(monthKey, metricCode, edit.value)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Gagal menyimpan persentase'
      )
    } finally {
      setDraft((current) => (current === edit ? undefined : current))
    }
  }
  const saveLatest = useEffectEvent(() => {
    if (draft) void save(draft)
  })

  useEffect(() => {
    if (disabled || !draft || draft.value === undefined) return
    const timer = setTimeout(() => saveLatest(), 400)
    return () => clearTimeout(timer)
  }, [disabled, draft])

  const commit = () => {
    if (!draft) return
    if (draft.value === undefined) {
      toast.error('Isi persentase dengan angka antara 0 dan 100')
      setDraft(undefined)
      return
    }
    void save(draft)
  }

  if (disabled) {
    return (
      <div
        className='flex h-7 items-center justify-center gap-1 text-xs text-muted-foreground tabular-nums'
        title={reason}
      >
        <span>{savedText ? `${savedText}%` : '-'}</span>
        {showLock && <Lock className='h-3 w-3' aria-label={reason} />}
      </div>
    )
  }

  return (
    <Input
      type='number'
      min={0}
      max={100}
      step='0.1'
      aria-label={label}
      aria-busy={
        isPending || (draft !== undefined && draft.value !== undefined)
      }
      aria-invalid={draft !== undefined && draft.value === undefined}
      value={draft?.text ?? savedText}
      onChange={(event) =>
        setDraft({
          text: event.currentTarget.value,
          value: readPercentage(event.currentTarget),
        })
      }
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        }
      }}
      className='mx-auto block h-7 w-full max-w-18 appearance-none px-1 text-center text-xs tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
      inputMode='decimal'
    />
  )
}
