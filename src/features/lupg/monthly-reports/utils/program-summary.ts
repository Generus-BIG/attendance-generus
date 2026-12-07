import { PROGRAM_ORDER } from '../../constants'
import {
  getTurbaProgressByMonth,
  TURBA_GPN,
} from '../../programs/utils/turba-progress'
import { type ProgramDefinitionRow, type ProgramReportRow } from '../../types'

export function selectReportPrograms(programs: ProgramDefinitionRow[]) {
  const visible = programs.filter(
    (program) => program.active || program.code === 'SHOLAT_ACR'
  )
  const byCode = new Map(visible.map((program) => [program.code, program]))
  return [
    ...PROGRAM_ORDER.flatMap((code) => {
      const program = byCode.get(code)
      return program ? [program] : []
    }),
    ...visible.filter(
      (program) =>
        !PROGRAM_ORDER.includes(program.code as (typeof PROGRAM_ORDER)[number])
    ),
  ]
}

export type ProgramSummary = {
  currentPct: number | null
  prevPct: number | null
  countCurrent: number | null
  denomCurrent: number | null
}

export function programSummary(params: {
  program: Pick<ProgramDefinitionRow, 'code' | 'reporting_style'>
  currentMonthKey: string
  reportByMonthKey: Map<string, { id: string }>
  programRowByReportId: Map<string, ProgramReportRow>
}): ProgramSummary {
  const { program, currentMonthKey, reportByMonthKey, programRowByReportId } =
    params
  const prevMonthKey = shiftMonthKey(currentMonthKey, -1)

  if (program.code === TURBA_GPN && program.reporting_style !== 'quarterly') {
    const progress = getTurbaProgressByMonth(
      Number(currentMonthKey.slice(0, 4)),
      reportByMonthKey,
      programRowByReportId
    )
    const current = progress.get(currentMonthKey)
    return {
      currentPct: current?.percentage ?? null,
      prevPct: progress.get(prevMonthKey)?.percentage ?? null,
      countCurrent: current?.capaian ?? null,
      denomCurrent: current?.sensus ?? null,
    }
  }

  const monthToPct = (
    mk: string
  ): {
    pct: number | null
    count: number | null
    denom: number | null
  } => {
    const report = reportByMonthKey.get(mk)
    if (!report) return { pct: null, count: null, denom: null }
    const row = programRowByReportId.get(report.id)
    if (!row) return { pct: null, count: null, denom: null }
    const count = row.count_this_month ?? 0
    const denom = row.denominator ?? 0
    if (denom <= 0) return { pct: null, count, denom }
    return { pct: Math.round((count / denom) * 100), count, denom }
  }

  const current = monthToPct(currentMonthKey)
  const prev = monthToPct(prevMonthKey)

  return {
    currentPct: current.pct,
    prevPct: prev.pct,
    countCurrent: current.count,
    denomCurrent: current.denom,
  }
}

function shiftMonthKey(mk: string, delta: number): string {
  const [y, m] = mk.split('-').map(Number)
  const total = y * 12 + (m - 1) + delta
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return `${ny}-${String(nm).padStart(2, '0')}`
}
