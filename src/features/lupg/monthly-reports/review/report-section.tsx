import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  useHasPendingConfirmationInputs,
  useMonthlyReport,
} from '../../hooks/use-lupg-queries'
import { isReportMonthAvailable } from '../../utils/month-utils'
import { SubmitCard } from '../components/submit-card'
import { CharacterMonitoringSection } from '../sections/character-monitoring-section'
import { CharacterTargetSection } from '../sections/character-target-section'
import { DokumentasiSection } from '../sections/dokumentasi-section'
import { MustinSection } from '../sections/mustin-section'
import { SarprasSection } from '../sections/sarpras-section'
import { SensusPreviewSection } from '../sections/sensus-preview-section'
import { ShodaqohSection } from '../sections/shodaqoh-section'
import { type GroupSection } from './model'
import { type ReviewGroup } from './use-report-review'

export type DetailSection = GroupSection | 'status'

const SECTIONS = {
  sensus: SensusPreviewSection,
  sarpras: SarprasSection,
  shodaqoh: ShodaqohSection,
  mustin: MustinSection,
  materi: CharacterTargetSection,
  karakter: CharacterMonitoringSection,
  dokumentasi: DokumentasiSection,
}

export function ReportSection({
  group,
  month,
  section,
  editing,
  pendingEdits = false,
  createPending,
  onCreate,
}: {
  group: ReviewGroup
  month: string
  section: DetailSection
  editing: boolean
  pendingEdits?: boolean
  createPending: boolean
  onCreate: () => void
}) {
  const detail = useMonthlyReport(group.report?.id)
  const pendingConfirmation = useHasPendingConfirmationInputs(
    section === 'status' ? group.report?.id : undefined
  )
  const report = detail.data
  const locked = report?.locked || !isReportMonthAvailable(month)

  if (detail.isLoading) {
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        Memuat laporan…
      </p>
    )
  }
  if (detail.isError) {
    return (
      <div className='space-y-2'>
        <p role='alert' className='text-sm text-destructive'>
          Laporan gagal dimuat.
        </p>
        <Button
          type='button'
          variant='outline'
          onClick={() => void detail.refetch()}
        >
          Coba lagi
        </Button>
      </div>
    )
  }
  if (!report) {
    return (
      <div className='space-y-3 rounded-lg border p-4'>
        <p className='text-sm text-muted-foreground'>
          Laporan {group.name} belum dibuat.
        </p>
        {editing && !locked && (
          <Button type='button' onClick={onCreate} disabled={createPending}>
            Buat laporan
          </Button>
        )}
      </div>
    )
  }
  if (section === 'status') {
    return (
      <SubmitCard
        key={report.id}
        report={report}
        pendingEdits={pendingEdits || pendingConfirmation}
      />
    )
  }

  const Section = SECTIONS[section]
  const finding = group.findings[section]
  return (
    <div className='@container/report-section min-w-0 space-y-4'>
      <SectionFindings finding={finding} />
      <Section
        key={report.id}
        report={report}
        readOnly={Boolean(locked) || !editing}
        monthOnly={section === 'shodaqoh' ? month : undefined}
        variant={section === 'sensus' ? 'review' : undefined}
      />
    </div>
  )
}

function SectionFindings({
  finding,
}: {
  finding: ReviewGroup['findings'][GroupSection]
}) {
  if (!finding.missing.length) return null

  const title = finding.kind === 'required' ? 'Wajib diisi' : 'Perlu dicek'
  const items = (
    <ul className='mt-1 list-disc space-y-1 ps-5 wrap-break-word text-muted-foreground'>
      {finding.missing.map((name, index) => (
        <li key={`${index}-${name}`}>{name}</li>
      ))}
    </ul>
  )

  return finding.missing.length > 3 ? (
    <details className='group rounded-md border bg-muted/50 px-3 text-sm'>
      <summary className='flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden'>
        <span>
          {title} ({finding.missing.length})
        </span>
        <ChevronDown
          aria-hidden='true'
          className='size-4 shrink-0 group-open:rotate-180'
        />
      </summary>
      <div className='pb-3'>{items}</div>
    </details>
  ) : (
    <div className='rounded-md border bg-muted/50 px-3 py-2 text-sm'>
      <p className='font-medium'>{title}</p>
      {items}
    </div>
  )
}
