import { type ProgramReportRow } from '../../types'
import { allMonthKeysForYear } from './editability'

export const TURBA_GPN = 'TURBA_GPN'

export type TurbaProgress = {
  capaian: number | null
  sensus: number | null
  previousSensus: number | null
  percentage: number | null
}

export function getTurbaProgressByMonth(
  year: number,
  reportByMonthKey: ReadonlyMap<string, { id: string }>,
  programRowByReportId: ReadonlyMap<string, ProgramReportRow>
): Map<string, TurbaProgress> {
  const progress = new Map<string, TurbaProgress>()
  let capaian: number | null = null
  let sensus: number | null = null

  for (const monthKey of allMonthKeysForYear(year)) {
    const report = reportByMonthKey.get(monthKey)
    const row = report && programRowByReportId.get(report.id)
    const previousSensus = sensus

    if (row) {
      capaian = (capaian ?? 0) + row.count_this_month
      if (row.denominator > 0) sensus = row.denominator
    }

    progress.set(monthKey, {
      capaian,
      sensus,
      previousSensus,
      percentage:
        sensus != null && capaian != null
          ? Math.round((capaian / sensus) * 100)
          : null,
    })
  }

  return progress
}
