import { supabase } from '@/lib/supabase'
import {
  ensureMonthlyReport,
  getMonthlyReport,
} from '../services/monthly-report.service'
import { type MonthlyReportRow, type ProgramReportRow } from '../types'
import { isReportMonthAvailable } from '../utils/month-utils'
import { type NikahClusterExtras, parseNikahClusterExtras } from './types'

export interface YearlyProgramData {
  /** All monthly reports for this kelompok within the year (0..12 rows). */
  monthlyReports: MonthlyReportRow[]
  /** All program_reports joined to those monthly_reports. */
  programReports: ProgramReportRow[]
}

/**
 * Fetch all monthly reports for (kelompokId, year) and their program_reports in 2 queries.
 * Empty months are absent from the result — UI pivots + fills blanks.
 */
export async function listYearlyProgramData(
  kelompokId: string | undefined,
  year: number
): Promise<YearlyProgramData> {
  const from = `${year}-01-01`
  const to = `${year}-12-01`

  let q = supabase
    .from('lupg_monthly_reports')
    .select('*')
    .gte('month', from)
    .lte('month', to)
    .order('month')
  if (kelompokId) q = q.eq('kelompok_id', kelompokId)

  const { data: reports, error: e1 } = await q
  if (e1) throw e1
  const monthlyReports = (reports ?? []) as MonthlyReportRow[]

  if (monthlyReports.length === 0) {
    return { monthlyReports, programReports: [] }
  }

  const reportIds = monthlyReports.map((r) => r.id)
  const { data: progs, error: e2 } = await supabase
    .from('lupg_program_reports')
    .select('*')
    .in('monthly_report_id', reportIds)
  if (e2) throw e2

  return {
    monthlyReports,
    programReports: (progs ?? []) as ProgramReportRow[],
  }
}

export interface UpsertProgramMonthInput {
  kelompok_id: string
  month: string // 'YYYY-MM'
  program_code: string
  denominator: number
  count_this_month: number
  /** Optional free-text "Hasil Temuan" / "Keterangan". Persisted to lupg_program_reports.notes. */
  notes?: string | null
  /** Optional program-specific extras jsonb. NIKAH_JM uses {not_ready, ready, married}. */
  extras?: Record<string, number>
}

/**
 * Upsert a program report cell for a specific month.
 * Auto-ensures the target monthly_report exists for (kelompok_id, month) before upsert.
 * Ignores count_prev_month (monthly_series model doesn't use it).
 */
export async function upsertProgramMonth(
  input: UpsertProgramMonthInput
): Promise<ProgramReportRow> {
  if (input.count_this_month > input.denominator) {
    throw new Error('Jumlah capaian tidak boleh melebihi jumlah sensus')
  }
  const report = await ensureMonthlyReport(input.kelompok_id, input.month)

  // Only include notes / extras in the payload when the caller provided them,
  // so we don't overwrite existing values with undefined.
  const payload: Record<string, unknown> = {
    monthly_report_id: report.id,
    program_code: input.program_code,
    denominator: input.denominator,
    count_this_month: input.count_this_month,
    count_prev_month: null,
  }
  if (input.notes !== undefined) {
    payload.notes = input.notes?.trim() ? input.notes.trim() : null
  }
  if (input.extras !== undefined) {
    payload.extras = input.extras
  }

  const { data, error } = await supabase
    .from('lupg_program_reports')
    .upsert(payload, { onConflict: 'monthly_report_id,program_code' })
    .select()
    .single()
  if (error) throw error
  return data as ProgramReportRow
}

export type SaveProgramMonthFieldsInput = Pick<
  UpsertProgramMonthInput,
  'kelompok_id' | 'month' | 'program_code'
> & {
  inheritedDenominator?: number
  changes: Partial<
    Pick<UpsertProgramMonthInput, 'denominator' | 'count_this_month' | 'notes'>
  > & {
    extras?: Partial<NikahClusterExtras>
  }
}

export async function saveProgramMonthFields(
  input: SaveProgramMonthFieldsInput
): Promise<ProgramReportRow> {
  const { kelompok_id, month, program_code, changes, inheritedDenominator } =
    input
  const parent = await getMonthlyReport(kelompok_id, month)
  if (!parent || parent.locked || !isReportMonthAvailable(month)) {
    throw new Error('Laporan periode ini belum tersedia atau terkunci.')
  }

  const { data, error } = await supabase
    .from('lupg_program_reports')
    .select('*')
    .eq('monthly_report_id', parent.id)
    .eq('program_code', program_code)
    .maybeSingle()
  if (error) throw error
  const existing = data as ProgramReportRow | null
  const useInheritedDenominator =
    program_code === 'TURBA_GPN' &&
    changes.count_this_month !== undefined &&
    changes.denominator === undefined &&
    !existing?.denominator &&
    !!inheritedDenominator
  const denominator =
    changes.denominator ??
    (useInheritedDenominator ? inheritedDenominator : existing?.denominator)
  const count = changes.count_this_month ?? existing?.count_this_month
  if (denominator == null || count == null) {
    throw new Error('Lengkapi angka program sebelum menyimpan.')
  }
  const extras = changes.extras
    ? {
        ...(existing?.extras &&
        typeof existing.extras === 'object' &&
        !Array.isArray(existing.extras)
          ? existing.extras
          : {}),
        ...changes.extras,
      }
    : undefined
  const editsNumbers =
    changes.denominator !== undefined ||
    changes.count_this_month !== undefined ||
    changes.extras
  if (editsNumbers) {
    const cluster =
      program_code === 'NIKAH_JM'
        ? parseNikahClusterExtras(extras ?? existing?.extras)
        : undefined
    if (
      count > denominator ||
      (cluster &&
        cluster.not_ready + cluster.ready + cluster.married > denominator)
    ) {
      throw new Error('Jumlah realisasi tidak boleh melebihi sensus.')
    }
  }

  const patch = {
    ...changes,
    ...(useInheritedDenominator ? { denominator } : {}),
    ...(changes.notes !== undefined
      ? { notes: changes.notes?.trim() || null }
      : {}),
    ...(extras ? { extras } : {}),
  }
  if (!existing) {
    const { data: inserted, error: insertError } = await supabase
      .from('lupg_program_reports')
      .insert({
        ...patch,
        monthly_report_id: parent.id,
        program_code,
        denominator,
        count_this_month: count,
      })
      .select()
      .single()
    if (insertError?.code === '23505')
      throw new Error('Isian program baru saja dibuat. Coba simpan lagi.')
    if (insertError) throw insertError
    return inserted as ProgramReportRow
  }

  let update = supabase
    .from('lupg_program_reports')
    .update(patch)
    .eq('id', existing.id)
    .eq('updated_at', existing.updated_at)
  if (editsNumbers) {
    update = update
      .eq('denominator', existing.denominator)
      .eq('count_this_month', existing.count_this_month)
    if (program_code === 'NIKAH_JM') {
      update =
        existing.extras == null
          ? update.is('extras', null)
          : update.eq('extras', JSON.stringify(existing.extras))
    }
  }
  const { data: saved, error: saveError } = await update.select().maybeSingle()
  if (saveError) throw saveError
  if (!saved) throw new Error('Isian program berubah saat disimpan. Coba lagi.')
  return saved as ProgramReportRow
}
