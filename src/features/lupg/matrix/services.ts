import { supabase } from '@/lib/supabase'
import {
  ensureMonthlyReport,
  getMonthlyReport,
} from '../services/monthly-report.service'
import {
  type MetricReportRow,
  type MonthlyReportRow,
  type SaveMetricMonthInput,
  type YearlyMatrixData,
} from '../types'

/**
 * Fetch all monthly reports for (kelompokId, year) and their metric_reports in 2 queries.
 * Empty months are absent from the result — UI pivots + fills blanks.
 */
export async function listYearlyMatrixData(
  kelompokId: string,
  year: number
): Promise<YearlyMatrixData> {
  const from = `${year}-01-01`
  const to = `${year}-12-01`

  const { data: reports, error: e1 } = await supabase
    .from('lupg_monthly_reports')
    .select('*')
    .eq('kelompok_id', kelompokId)
    .gte('month', from)
    .lte('month', to)
    .order('month')
  if (e1) throw e1
  const monthlyReports = (reports ?? []) as MonthlyReportRow[]

  if (monthlyReports.length === 0) {
    return { monthlyReports, metricReports: [] }
  }

  const reportIds = monthlyReports.map((r) => r.id)
  const { data: metrics, error: e2 } = await supabase
    .from('lupg_metric_reports')
    .select('*')
    .in('monthly_report_id', reportIds)
  if (e2) throw e2

  return {
    monthlyReports,
    metricReports: (metrics ?? []) as MetricReportRow[],
  }
}

export async function saveMetricMonth(
  input: SaveMetricMonthInput
): Promise<{
  report: MonthlyReportRow
  metric: MetricReportRow | null
} | null> {
  const { kelompok_id, month, metric_code, current_value } = input

  if (current_value === null) {
    const report = await getMonthlyReport(kelompok_id, month)
    if (!report) return null

    const { data: deleted, error } = await supabase
      .from('lupg_metric_reports')
      .delete()
      .eq('monthly_report_id', report.id)
      .eq('metric_code', metric_code)
      .select('id')
    if (error) throw error

    // RLS can hide a row from DELETE while leaving it readable.
    if (!deleted?.length) {
      const { data: remaining, error: readError } = await supabase
        .from('lupg_metric_reports')
        .select('id')
        .eq('monthly_report_id', report.id)
        .eq('metric_code', metric_code)
        .maybeSingle()
      if (readError) throw readError
      if (remaining)
        throw new Error('Persentase gagal dikosongkan. Periksa akses laporan.')
    }

    return { report, metric: null }
  }

  const report = await ensureMonthlyReport(kelompok_id, month)
  const { data, error } = await supabase
    .from('lupg_metric_reports')
    .upsert(
      {
        monthly_report_id: report.id,
        metric_code,
        current_value,
        prev_value: null,
        denominator: null,
        notes: null,
      },
      { onConflict: 'monthly_report_id,metric_code' }
    )
    .select()
    .single()
  if (error) throw error
  return { report, metric: data as MetricReportRow }
}
