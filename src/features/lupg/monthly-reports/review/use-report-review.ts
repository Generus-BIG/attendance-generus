import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  useActiveCharacterMonitoringActivities,
  useActiveSarprasItems,
  useAllPrograms,
  useCharacterMonitoringReportsBatch,
  useCharacterTargetItemsForMonth,
  useCharacterTargetReportsBatch,
  useMonthlyReports,
} from '../../hooks/use-lupg-queries'
import {
  fetchKelompokList,
  fetchPhotoReportIds,
  fetchReportRows,
} from '../../services/report-batches.service'
import { type MonthlyReportRow, type ProgramReportRow } from '../../types'
import { firstDayOfMonth, monthKeyFromDate } from '../../utils/month-utils'
import { selectReportPrograms } from '../utils/program-summary'
import { getReviewFindings } from './model'

async function fetchReviewRows(
  reportIds: string[],
  programReportIds: string[]
) {
  const [metricRows, programRows, sarprasRows, shodaqohRows, photoRows] =
    await Promise.all([
      fetchReportRows('lupg_metric_reports', reportIds),
      fetchReportRows('lupg_program_reports', programReportIds),
      fetchReportRows('lupg_sarpras_reports', reportIds),
      fetchReportRows('lupg_shodaqoh', reportIds),
      fetchPhotoReportIds(reportIds),
    ])
  return {
    metricRows,
    programRows,
    sarprasRows,
    shodaqohRows,
    photoRows,
  }
}

export type ReviewGroup = {
  id: string
  name: string
  report?: MonthlyReportRow
  reportsByMonth: ReadonlyMap<string, MonthlyReportRow>
  programsByMonth: ReadonlyMap<string, ReadonlyMap<string, ProgramReportRow>>
  metrics: ReadonlyMap<string, number>
  findings: ReturnType<typeof getReviewFindings>
}

export function useReportReview(month: string) {
  const year = Number(month.slice(0, 4))
  const monthIndex = Number(month.slice(5, 7))
  const groupsQuery = useQuery({
    queryKey: ['lookup_values', 'GROUP'],
    queryFn: fetchKelompokList,
  })
  const reports = useMonthlyReports({ fromMonth: `${year}-01`, toMonth: month })
  const monthlyReportIds = (reports.data ?? [])
    .filter((report) => report.month === firstDayOfMonth(month))
    .map((report) => report.id)
    .sort()
  const programReportIds = (reports.data ?? [])
    .map((report) => report.id)
    .sort()
  const rows = useQuery({
    queryKey: [
      'lupg',
      'report-review',
      month,
      monthlyReportIds,
      programReportIds,
    ],
    queryFn: () => fetchReviewRows(monthlyReportIds, programReportIds),
    enabled: reports.isSuccess,
  })
  const programDefinitions = useAllPrograms()
  const sarprasItems = useActiveSarprasItems()
  const targetItems = useCharacterTargetItemsForMonth(year, monthIndex)
  const targetRows = useCharacterTargetReportsBatch(monthlyReportIds)
  const characterActivities = useActiveCharacterMonitoringActivities()
  const characterRows = useCharacterMonitoringReportsBatch(monthlyReportIds)
  const queries = [
    groupsQuery,
    reports,
    rows,
    programDefinitions,
    sarprasItems,
    targetItems,
    targetRows,
    characterActivities,
    characterRows,
  ]
  const loading = queries.some((query) => query.isLoading)
  const error = queries.some((query) => query.isError)
  const programs = useMemo(
    () => selectReportPrograms(programDefinitions.data ?? []),
    [programDefinitions.data]
  )
  const reportRows = rows.data

  const groups = useMemo<ReviewGroup[]>(() => {
    if (!reportRows) return []
    return (groupsQuery.data ?? []).map(({ id, value: name }) => {
      const reportsByMonth = new Map(
        (reports.data ?? [])
          .filter((r) => r.kelompok_id === id)
          .map((r) => [monthKeyFromDate(r.month), r] as const)
      )
      const report = reportsByMonth.get(month)
      const programsByMonth = new Map(
        [...reportsByMonth].map(
          ([key, parent]) =>
            [
              key,
              new Map(
                reportRows.programRows
                  .filter((row) => row.monthly_report_id === parent.id)
                  .map((row) => [row.program_code, row] as const)
              ),
            ] as const
        )
      )
      const metrics = new Map(
        reportRows.metricRows
          .filter((r) => r.monthly_report_id === report?.id)
          .map((r) => [r.metric_code, r.current_value] as const)
      )
      const findings = getReviewFindings({
        month,
        report,
        metrics,
        programs,
        programRowsByMonth: programsByMonth,
        sarprasItems: sarprasItems.data ?? [],
        sarprasRows: reportRows.sarprasRows.filter(
          (r) => r.monthly_report_id === report?.id
        ),
        targetItems: targetItems.data?.items ?? [],
        targetRows: (targetRows.data ?? []).filter(
          (r) => r.monthly_report_id === report?.id
        ),
        characterActivities: characterActivities.data ?? [],
        characterRows: (characterRows.data ?? []).filter(
          (r) => r.monthly_report_id === report?.id
        ),
        hasShodaqoh: reportRows.shodaqohRows.some(
          (r) => r.monthly_report_id === report?.id
        ),
        photoCount: reportRows.photoRows.filter(
          (r) => r.report_id === report?.id
        ).length,
      })
      return {
        id,
        name,
        report,
        reportsByMonth,
        programsByMonth,
        metrics,
        findings,
      }
    })
  }, [
    groupsQuery.data,
    reports.data,
    month,
    programs,
    reportRows,
    sarprasItems.data,
    targetItems.data,
    targetRows.data,
    characterActivities.data,
    characterRows.data,
  ])

  return {
    groups,
    programs,
    error,
    loading,
    retry: () =>
      queries
        .filter((query) => query.isError)
        .forEach((query) => void query.refetch()),
  }
}
