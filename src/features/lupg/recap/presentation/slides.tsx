// Thin slide builder: composes per-slide renderers into the final ordered deck.
// Each renderer lives in `./slide-renderers/render-*.tsx`.
import { type ReactNode } from 'react'
import { PROGRAM_ORDER } from '../../constants'
import {
  type CharacterMonitoringActivityRow,
  type CharacterMonitoringReportRow,
  type CharacterTargetItemRow,
  type CharacterTargetLevel,
  type CharacterTargetReportRow,
  type MetricDefinitionRow,
  type MetricReportRow,
  type MonthlyReportRow,
  type MustinNoteRow,
  type MustinTemplateRow,
  type ProgramDefinitionRow,
  type ProgramReportRow,
  type SarprasItemRow,
  type SarprasReportRow,
  type SensusCellRow,
  type SensusRow,
  type ShodaqohRow,
} from '../../types'
import { TARGET_LEVELS } from '../../utils/character-targets'
import { formatMonthLabel } from '../../utils/month-utils'
import { CaptureContext } from './context/capture-context'
import { renderCharacterMonitoringRecapSlide } from './slide-renderers/render-character-monitoring'
import { renderCharacterTargetRecapSlide } from './slide-renderers/render-character-targets'
import { renderClosingSlide } from './slide-renderers/render-closing'
import { renderCoverSlide } from './slide-renderers/render-cover'
import {
  renderDokumentasiSlides,
  type ActivityPhotoWithUrl,
} from './slide-renderers/render-dokumentasi'
import {
  renderMetricsAggregateSlide,
  renderMetricsCompareSlide,
  renderMetricsTableSlide,
} from './slide-renderers/render-metrics'
import { renderMustinSlide } from './slide-renderers/render-mustin'
import { renderProgramSlide } from './slide-renderers/render-program'
import { renderSarprasSlide } from './slide-renderers/render-sarpras'
import { renderSensusSlide } from './slide-renderers/render-sensus'
import { renderShodaqohSlide } from './slide-renderers/render-shodaqoh'
import { renderStatusSlide } from './slide-renderers/render-status'

export interface Slide {
  key: string
  title: string
  photos?: ActivityPhotoWithUrl[]
  render: () => ReactNode
}

export interface Kelompok {
  id: string
  value: string
}

export type PresentationMonthlyReport = MonthlyReportRow & {
  last_editor_display_name?: string | null
  submitter_display_name?: string | null
}

export interface PresentationData {
  selectedSlideKeys?: string[] | null
  monitoringTotals?: Record<string, number>
  metricsAvailable?: boolean
  metricSeries?: Record<string, Record<string, number>>
  monthKey: string
  kelompokList: Kelompok[]
  reports: PresentationMonthlyReport[]
  programs: ProgramDefinitionRow[]
  metrics: MetricDefinitionRow[]
  sarprasItems: SarprasItemRow[]
  sensusCells: SensusCellRow[]
  monitoringMasterSensus?: SensusRow[]
  monitoringDerivedSensus?: Pick<
    SensusCellRow,
    'kelompok_id' | 'category_code' | 'count'
  >[]
  programReports: ProgramReportRow[]
  metricReports: MetricReportRow[]
  sarprasReports: SarprasReportRow[]
  shodaqohRows: ShodaqohRow[]
  mustinRows: MustinNoteRow[]
  mustinTemplates?: MustinTemplateRow[]
  characterTargetItems?: CharacterTargetItemRow[]
  characterTargetReports?: CharacterTargetReportRow[]
  characterActivities?: CharacterMonitoringActivityRow[]
  characterReports?: CharacterMonitoringReportRow[]
  kelompokFilter?: string
  activityPhotos?: ActivityPhotoWithUrl[]

  // Yearly trend data (kelompok mode):
  yearlyMonthlyReports?: MonthlyReportRow[]
  yearlyProgramReports?: ProgramReportRow[]
  yearlyMetricReports?: MetricReportRow[]
  yearlyMetricMonthlyReports?: MonthlyReportRow[]
  yearlyShodaqohRows?: ShodaqohRow[]
}

// orderPrograms orders the programs array using the shared PROGRAM_ORDER constant.

function orderPrograms(
  programs: ProgramDefinitionRow[]
): ProgramDefinitionRow[] {
  const byCode = new Map(programs.map((p) => [p.code, p]))
  const ordered: ProgramDefinitionRow[] = []
  for (const code of PROGRAM_ORDER) {
    const p = byCode.get(code)
    if (p) ordered.push(p)
  }
  return ordered
}

export function buildSlides(
  data: PresentationData,
  options?: { capture?: boolean }
): Slide[] {
  const {
    monthKey,
    kelompokList,
    reports,
    programs,
    metrics,
    sarprasItems,
    sensusCells,
    monitoringMasterSensus = [],
    monitoringDerivedSensus = [],
    programReports,
    metricReports,
    sarprasReports,
    shodaqohRows,
    mustinRows,
    mustinTemplates = [],
    characterTargetItems = [],
    characterTargetReports = [],
    characterActivities = [],
    characterReports = [],
    kelompokFilter,
    yearlyMonthlyReports = [],
    yearlyProgramReports = [],
    yearlyMetricReports = [],
    yearlyMetricMonthlyReports = [],
    yearlyShodaqohRows = [],
  } = data

  const effectiveKelompokList = kelompokFilter
    ? kelompokList.filter((k) => k.id === kelompokFilter)
    : kelompokList

  const isSingleKelompok =
    !!kelompokFilter && effectiveKelompokList.length === 1

  const monthLabel = formatMonthLabel(monthKey).toUpperCase()

  const scope = (() => {
    if (!isSingleKelompok || !effectiveKelompokList[0]) return 'DESA BIG'
    const raw = effectiveKelompokList[0].value
    // Strip any leading "Kel", "KEL.", "Kel.", etc. then re-prefix uniformly.
    const stripped = raw.replace(/^kel\.?\s*/i, '').trim()
    return `KEL. ${stripped.toUpperCase()}`
  })()

  const orderedPrograms = orderPrograms(programs)
  const hasMetrics = data.metricsAvailable ?? metrics.length > 0
  const selected = data.selectedSlideKeys
    ? new Set(data.selectedSlideKeys)
    : null
  const activityPhotos = (data.activityPhotos ?? []).filter(
    (photo) => !selected || selected.has(`photo:${photo.id}`)
  )

  // Two-pass build so SlideFrame footer can show "N / T".
  // Pass 1: collect descriptors.
  type Descriptor =
    | { kind: 'cover' }
    | { kind: 'status' }
    | { kind: 'sensus' }
    | { kind: 'metrics-table' }
    | {
        kind: 'metrics-compare'
        codes: readonly string[]
        monthsBack: number
        titleSuffix: string
      }
    | { kind: 'metrics-aggregate' }
    | { kind: 'sarpras' }
    | { kind: 'shodaqoh' }
    | { kind: 'program'; program: ProgramDefinitionRow }
    | { kind: 'character-target-recap'; level: CharacterTargetLevel }
    | {
        kind: 'character-monitoring-recap'
        level?: 'ACR' | 'APR' | 'AR' | 'GPN'
      }
    | { kind: 'mustin'; kelompok: Kelompok }
    | { kind: 'dokumentasi' }
    | { kind: 'closing' }

  const descriptors: Descriptor[] = []
  descriptors.push({ kind: 'cover' })
  if (!isSingleKelompok) descriptors.push({ kind: 'status' })
  descriptors.push({ kind: 'sensus' })
  if (hasMetrics) {
    descriptors.push({ kind: 'metrics-table' })
    descriptors.push({
      kind: 'metrics-compare',
      codes: ['ACR', 'APR', 'AR'],
      monthsBack: 3,
      titleSuffix: 'ACR · APR · AR',
    })
    descriptors.push({
      kind: 'metrics-compare',
      codes: ['GPN_A', 'GPN_B'],
      monthsBack: 5,
      titleSuffix: 'GPN A · GPN B',
    })
    descriptors.push({ kind: 'metrics-aggregate' })
  }
  descriptors.push({ kind: 'sarpras' })
  descriptors.push({ kind: 'shodaqoh' })
  for (const program of orderedPrograms) {
    descriptors.push({ kind: 'program', program })
  }
  descriptors.push({ kind: 'character-monitoring-recap' })
  for (const level of TARGET_LEVELS) {
    descriptors.push({ kind: 'character-target-recap', level })
  }
  for (const kelompok of effectiveKelompokList) {
    descriptors.push({ kind: 'mustin', kelompok })
  }
  if (activityPhotos.length > 0) {
    descriptors.push({ kind: 'dokumentasi' })
  }
  descriptors.push({ kind: 'closing' })

  const included = descriptors.filter((d) => {
    if (!selected || d.kind === 'dokumentasi') return true
    switch (d.kind) {
      case 'program':
        return selected.has(`program-${d.program.code}`)
      case 'mustin':
        return selected.has(`mustin-${d.kelompok.id}`)
      case 'character-target-recap':
        return selected.has(`character-target-recap-${d.level}`)
      case 'metrics-compare':
        return selected.has(`metrics-compare-${d.codes.join('-')}`)
      default:
        return selected.has(d.kind)
    }
  })
  const totalSlides =
    included.length +
    (activityPhotos.length ? Math.ceil(activityPhotos.length / 2) - 1 : 0)

  // Pass 2: materialize.
  const slides: Slide[] = []

  for (const d of included) {
    // Documentation may expand into multiple slides, so use the materialized
    // count rather than descriptor position for continuous footer numbering.
    const slideNumber = slides.length + 1

    switch (d.kind) {
      case 'cover': {
        slides.push(
          renderCoverSlide({
            monthKey,
            monthLabel,
            isSingleKelompok,
            scope,
            pertemuanCount: undefined,
          })
        )
        break
      }
      case 'status': {
        slides.push(
          renderStatusSlide({
            monthLabel,
            scope,
            effectiveKelompokList,
            reports,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'sensus': {
        slides.push(
          renderSensusSlide({
            monthKey,
            monthLabel,
            scope,
            isSingleKelompok,
            effectiveKelompokList,
            sensusCells,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'metrics-table': {
        slides.push(
          renderMetricsTableSlide({
            monthKey,
            monthLabel,
            scope,
            isSingleKelompok,
            kelompokFilter,
            effectiveKelompokList,
            metrics,
            reports,
            metricReports,
            metricSeries: data.metricSeries,
            yearlyMonthlyReports: yearlyMetricMonthlyReports,
            yearlyMetricReports,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'metrics-compare': {
        slides.push(
          renderMetricsCompareSlide({
            monthKey,
            monthLabel,
            scope,
            isSingleKelompok,
            kelompokFilter,
            kategoriCodes: d.codes,
            monthsBack: d.monthsBack,
            titleSuffix: d.titleSuffix,
            metrics,
            metricSeries: data.metricSeries,
            yearlyMonthlyReports: yearlyMetricMonthlyReports,
            yearlyMetricReports,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'metrics-aggregate': {
        slides.push(
          renderMetricsAggregateSlide({
            monthKey,
            monthLabel,
            scope,
            isSingleKelompok,
            kelompokFilter,
            metrics,
            metricSeries: data.metricSeries,
            yearlyMonthlyReports: yearlyMetricMonthlyReports,
            yearlyMetricReports,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'sarpras': {
        slides.push(
          renderSarprasSlide({
            monthLabel,
            scope,
            isSingleKelompok,
            effectiveKelompokList,
            reports,
            sarprasItems,
            sarprasReports,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'shodaqoh': {
        slides.push(
          renderShodaqohSlide({
            monthKey,
            monthLabel,
            scope,
            isSingleKelompok,
            kelompokFilter,
            effectiveKelompokList,
            reports,
            shodaqohRows,
            yearlyMonthlyReports,
            yearlyShodaqohRows,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'program': {
        slides.push(
          renderProgramSlide({
            program: d.program,
            monthKey,
            monthLabel,
            scope,
            isSingleKelompok,
            kelompokFilter,
            effectiveKelompokList,
            reports,
            programReports,
            yearlyMonthlyReports,
            yearlyProgramReports,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'character-target-recap': {
        slides.push(
          renderCharacterTargetRecapSlide({
            monthLabel,
            scope,
            isSingleKelompok,
            effectiveKelompokList,
            reports,
            targetItems: characterTargetItems,
            targetReports: characterTargetReports,
            level: d.level,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'character-monitoring-recap': {
        slides.push(
          renderCharacterMonitoringRecapSlide({
            monthLabel,
            scope,
            isSingleKelompok,
            effectiveKelompokList,
            reports,
            activities: characterActivities,
            characterReports,
            monitoringTotals: data.monitoringTotals,
            masterSensus: monitoringMasterSensus,
            derivedSensus: monitoringDerivedSensus,
            level: d.level,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'mustin': {
        slides.push(
          renderMustinSlide({
            monthLabel,
            scope,
            isSingleKelompok,
            kelompok: d.kelompok,
            reports,
            mustinRows,
            mustinTemplates,
            slideNumber,
            totalSlides,
          })
        )
        break
      }
      case 'dokumentasi': {
        const docSlides = renderDokumentasiSlides({
          monthLabel,
          scope,
          photos: activityPhotos,
          slideNumber,
          totalSlides,
        })
        slides.push(...docSlides)
        break
      }
      case 'closing': {
        slides.push(renderClosingSlide({ monthLabel }))
        break
      }
    }
  }

  if (!options?.capture) return slides
  const dualViews = new Set(
    isSingleKelompok
      ? []
      : [
          'sensus',
          ...orderedPrograms
            .filter(
              (p) => p.reporting_style === 'quarterly' && p.code !== 'NIKAH_JM'
            )
            .map((p) => `program-${p.code}`),
        ]
  )
  return slides.flatMap((slide) =>
    (dualViews.has(slide.key)
      ? (['data', 'analysis'] as const)
      : (['data'] as const)
    ).map((view) => ({
      ...slide,
      key: dualViews.has(slide.key) ? `${slide.key}-${view}` : slide.key,
      render: () => (
        <CaptureContext.Provider value={{ view }}>
          {slide.render()}
        </CaptureContext.Provider>
      ),
    }))
  )
}
