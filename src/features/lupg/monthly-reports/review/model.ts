import {
  ATTENDANCE_CATEGORIES,
  attendanceMetricCode,
  piketMetricCode,
} from '../../matrix/attendance-metrics'
import {
  getQuarterStartMonthKey,
  type Quarter,
} from '../../programs/utils/editability'
import {
  type CharacterMonitoringActivityRow,
  type CharacterMonitoringReportRow,
  type CharacterTargetItemRow,
  type CharacterTargetReportRow,
  type MonthlyReportRow,
  type ProgramDefinitionRow,
  type ProgramReportRow,
  type SarprasItemRow,
  type SarprasReportRow,
} from '../../types'
import { normalizeCharacterStatus } from '../../utils/character-monitoring'

export const REVIEW_SECTIONS = [
  { id: 'sensus', label: 'Sensus' },
  { id: 'kehadiran', label: 'Kehadiran' },
  { id: 'piket', label: 'Piket LUPG' },
  { id: 'program', label: 'Program Tracker' },
  { id: 'sarpras', label: 'Sarpras' },
  { id: 'shodaqoh', label: 'Shodaqoh' },
  { id: 'mustin', label: 'Resume Mustin' },
  { id: 'materi', label: 'Target Capaian Materi' },
  { id: 'karakter', label: 'Penerapan 29 Karakter' },
  { id: 'dokumentasi', label: 'Dokumentasi' },
] as const

export type ReviewSection = (typeof REVIEW_SECTIONS)[number]['id']
export type QuickSection = 'kehadiran' | 'piket' | 'program'
export type GroupSection = Exclude<ReviewSection, QuickSection>
export type AttendanceSection = Exclude<QuickSection, 'program'>

export function isQuickSection(
  section: ReviewSection
): section is QuickSection {
  return section === 'kehadiran' || section === 'piket' || section === 'program'
}

export const reviewMetricCode = {
  kehadiran: attendanceMetricCode,
  piket: piketMetricCode,
}

export function getProgramPeriod(
  month: string,
  program: Pick<ProgramDefinitionRow, 'code' | 'reporting_style'>
): { month: string; quarter?: Quarter } {
  if (program.code === 'NIKAH_JM' || program.reporting_style !== 'quarterly') {
    return { month }
  }
  const quarter = Math.ceil(Number(month.slice(5, 7)) / 3) as Quarter
  return {
    month: getQuarterStartMonthKey(quarter, Number(month.slice(0, 4))),
    quarter,
  }
}

type FindingKind = 'filled' | 'warning' | 'required' | 'info' | 'unavailable'

type Finding = {
  kind: FindingKind
  label: string
  missing: string[]
}

const finding = (
  kind: FindingKind,
  label: string,
  missing: string[] = []
): Finding => ({ kind, label, missing })

function coverage(total: number, missing: string[], unit = 'terisi'): Finding {
  if (!total) return finding('info', 'Tidak berlaku')
  return finding(
    missing.length ? 'warning' : 'filled',
    `${total - missing.length}/${total} ${unit}`,
    missing
  )
}

export function getReviewFindings(input: {
  month: string
  report?: Pick<
    MonthlyReportRow,
    'status' | 'mustin_attendance_kk' | 'mustin_sensus_kk'
  >
  metrics: ReadonlyMap<string, number>
  programs: readonly Pick<
    ProgramDefinitionRow,
    'code' | 'name' | 'reporting_style'
  >[]
  programRowsByMonth: ReadonlyMap<
    string,
    ReadonlyMap<
      string,
      Pick<ProgramReportRow, 'denominator' | 'count_this_month'>
    >
  >
  sarprasItems: readonly Pick<SarprasItemRow, 'id' | 'name'>[]
  sarprasRows: readonly Pick<SarprasReportRow, 'item_id'>[]
  targetItems: readonly Pick<
    CharacterTargetItemRow,
    'id' | 'detail_label' | 'material_label'
  >[]
  targetRows: readonly Pick<
    CharacterTargetReportRow,
    'target_item_id' | 'realization_percent'
  >[]
  characterActivities: readonly Pick<
    CharacterMonitoringActivityRow,
    'id' | 'activity_label' | 'level_code'
  >[]
  characterRows: readonly Pick<
    CharacterMonitoringReportRow,
    'activity_id' | 'status'
  >[]
  hasShodaqoh: boolean
  photoCount: number
}): Record<ReviewSection, Finding> {
  const { report, month } = input
  const program = coverage(
    input.programs.length,
    input.programs
      .filter(
        (definition) =>
          !input.programRowsByMonth
            .get(getProgramPeriod(month, definition).month)
            ?.has(definition.code)
      )
      .map((definition) => definition.name)
  )

  if (!report) {
    const missingReport = finding('unavailable', 'Belum dibuat')
    return {
      sensus: missingReport,
      kehadiran: missingReport,
      piket: missingReport,
      program,
      sarpras: missingReport,
      shodaqoh: missingReport,
      mustin: missingReport,
      materi: missingReport,
      karakter: missingReport,
      dokumentasi: missingReport,
    }
  }

  const attendance = (section: AttendanceSection) =>
    coverage(
      ATTENDANCE_CATEGORIES.length,
      ATTENDANCE_CATEGORIES.filter(
        ({ code }) => !input.metrics.has(reviewMetricCode[section](code))
      ).map(({ label }) => label)
    )
  const missingMustin = [
    report.mustin_attendance_kk == null && 'Kehadiran KK',
    report.mustin_sensus_kk == null && 'Sensus KK',
  ].filter((label): label is string => typeof label === 'string')
  const checkedSarpras = new Set(input.sarprasRows.map((row) => row.item_id))
  const filledTargets = new Set(
    input.targetRows
      .filter((row) => row.realization_percent != null)
      .map((row) => row.target_item_id)
  )
  const assessedActivities = new Set(
    input.characterRows
      .filter((row) => normalizeCharacterStatus(row.status) !== null)
      .map((row) => row.activity_id)
  )
  return {
    sensus: finding(
      'info',
      report.status === 'submitted' ? 'Snapshot Sensus' : 'Sensus terkini'
    ),
    kehadiran: attendance('kehadiran'),
    piket: attendance('piket'),
    program,
    sarpras: coverage(
      input.sarprasItems.length,
      input.sarprasItems
        .filter((item) => !checkedSarpras.has(item.id))
        .map((item) => item.name),
      'diperiksa'
    ),
    shodaqoh: input.hasShodaqoh
      ? finding('filled', 'Terisi')
      : finding('warning', 'Belum diisi', ['Shodaqoh']),
    mustin: missingMustin.length
      ? finding('required', 'Wajib diisi', missingMustin)
      : finding(
          'filled',
          `${report.mustin_attendance_kk}/${report.mustin_sensus_kk} KK`
        ),
    materi: coverage(
      input.targetItems.length,
      input.targetItems
        .filter((item) => !filledTargets.has(item.id))
        .map((item) => item.detail_label || item.material_label)
    ),
    karakter: coverage(
      input.characterActivities.length,
      input.characterActivities
        .filter((item) => !assessedActivities.has(item.id))
        .map((item) => `${item.level_code} · ${item.activity_label}`),
      'dinilai'
    ),
    dokumentasi: finding(
      'info',
      input.photoCount ? `${input.photoCount} foto` : 'Belum ada foto'
    ),
  }
}
