import { useState } from 'react'
import { Lock } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { TableCell, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useUpsertProgramMonth } from '../../hooks/use-lupg-queries'
import { type ProgramReportRow } from '../../types'
import { type EditabilityResult } from '../utils/editability'
import { type TurbaProgress } from '../utils/turba-progress'

interface Props {
  rowLabel: string
  kelompokId: string
  monthKey: string // 'YYYY-MM' — target month for upsert
  programCode: string
  existing: ProgramReportRow | undefined
  editability: EditabilityResult
  layout?: 'row' | 'card'
  turbaProgress?: TurbaProgress | null
}

export function ProgramEditableRow({
  rowLabel,
  kelompokId,
  monthKey,
  programCode,
  existing,
  editability,
  layout = 'row',
  turbaProgress,
}: Props) {
  const upsert = useUpsertProgramMonth(
    `${kelompokId}:${monthKey}:${programCode}`
  )
  const isTurba = turbaProgress !== undefined
  const previousSensus = turbaProgress?.previousSensus
  const savedDenominator =
    isTurba && existing?.denominator === 0
      ? ''
      : (existing?.denominator?.toString() ?? '')
  const savedCount = existing?.count_this_month?.toString() ?? ''
  const savedNotes = existing?.notes ?? ''
  const [denominatorDraft, setDenominatorDraft] = useState<string>()
  const [countDraft, setCountDraft] = useState<string>()
  const [notesDraft, setNotesDraft] = useState<string>()
  const denominator = denominatorDraft ?? savedDenominator
  const count = countDraft ?? savedCount
  const notes = notesDraft ?? savedNotes

  const denomNum = isTurba
    ? Number(denominator) || previousSensus || 0
    : parseInt(denominator, 10) || 0
  const countNum = isTurba ? Number(count) : parseInt(count, 10) || 0

  const save = async (includeNotes: boolean) => {
    if (!editability.editable) return
    if (includeNotes && notes === savedNotes) return
    if (
      !includeNotes &&
      isTurba &&
      denominator === savedDenominator &&
      count === savedCount
    ) {
      return
    }
    if (
      isTurba &&
      (!Number.isSafeInteger(denomNum) ||
        !Number.isSafeInteger(countNum) ||
        denomNum < 0 ||
        countNum < 0)
    ) {
      toast.error('Sensus dan Realisasi harus berupa bilangan bulat minimal 0')
      return
    }
    if (countNum > denomNum) {
      toast.error(
        isTurba
          ? 'Realisasi bulan ini tidak boleh melebihi Sensus'
          : 'Jumlah capaian tidak boleh melebihi jumlah sensus'
      )
      return
    }
    try {
      await upsert.mutateAsync({
        kelompok_id: kelompokId,
        month: monthKey,
        program_code: programCode,
        denominator: denomNum,
        count_this_month: countNum,
        ...(includeNotes ? { notes } : {}),
      })
      setDenominatorDraft((draft) =>
        draft === denominatorDraft ? undefined : draft
      )
      setCountDraft((draft) => (draft === countDraft ? undefined : draft))
      if (includeNotes) {
        setNotesDraft((draft) => (draft === notesDraft ? undefined : draft))
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan')
    }
  }

  const pct = isTurba
    ? turbaProgress?.percentage
    : denomNum > 0
      ? Math.round((countNum / denomNum) * 100)
      : null
  const capaian = turbaProgress?.capaian?.toLocaleString('id-ID') ?? '—'

  const disabled = !editability.editable
  const notesLabel =
    programCode === 'SHOLAT_ACR' || programCode === 'GMKM'
      ? 'Keterangan'
      : 'Hasil Temuan'
  const numericInputClass = isTurba
    ? 'h-11 text-right tabular-nums md:ml-auto md:h-9 md:max-w-24'
    : 'w-24'

  const sensusInput = (
    <Input
      type='number'
      min={0}
      max={isTurba ? undefined : denomNum}
      value={denominator}
      placeholder={
        previousSensus?.toString() ??
        (isTurba && existing?.denominator === 0 ? '0' : undefined)
      }
      aria-label={isTurba ? `Sensus ${rowLabel}` : undefined}
      aria-description={
        previousSensus != null && !denominator
          ? `Mengikuti Sensus terakhir tahun ini ${previousSensus}`
          : undefined
      }
      onChange={(e) => setDenominatorDraft(e.target.value)}
      onBlur={() => void save(false)}
      disabled={disabled}
      className={cn(
        numericInputClass,
        isTurba && 'placeholder:text-foreground/70'
      )}
      inputMode='numeric'
    />
  )

  const countInput = (
    <Input
      type='number'
      min={0}
      value={count}
      aria-label={isTurba ? `Realisasi ${rowLabel}` : undefined}
      onChange={(e) => setCountDraft(e.target.value)}
      onBlur={() => void save(false)}
      disabled={disabled}
      className={numericInputClass}
      inputMode='numeric'
    />
  )

  const notesInput = (
    <Textarea
      value={notes}
      aria-label={isTurba ? `Hasil Temuan ${rowLabel}` : undefined}
      onChange={(e) => setNotesDraft(e.target.value)}
      onBlur={() => void save(true)}
      disabled={disabled}
      rows={2}
      placeholder='Tulis temuan / keterangan (opsional)'
      className={cn('resize-y', isTurba ? 'min-w-0' : 'min-w-40')}
    />
  )

  const pctDisplay = pct != null ? `${pct}%` : isTurba ? '—' : '-'

  if (layout === 'card') {
    return (
      <div className='flex flex-col gap-2 rounded-md border border-border/70 bg-background p-3'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 text-[0.6875rem] font-medium tracking-[0.12em] text-muted-foreground uppercase'>
            <span>{rowLabel}</span>
            {disabled && (
              <Lock className='h-3 w-3' aria-label={editability.reason} />
            )}
          </div>
          {!isTurba && (
            <div className='text-sm font-semibold tabular-nums'>
              {pctDisplay}
            </div>
          )}
        </div>
        {disabled && editability.reason && (
          <div className='text-xs text-muted-foreground'>
            {editability.reason}
          </div>
        )}
        <div className='grid grid-cols-2 gap-2 text-sm'>
          <label className='flex flex-col gap-1'>
            <span className='text-xs text-muted-foreground'>Sensus</span>
            {sensusInput}
          </label>
          <label className='flex flex-col gap-1'>
            <span className='text-xs text-muted-foreground'>
              {isTurba ? 'Realisasi' : 'Jumlah'}
            </span>
            {countInput}
          </label>
        </div>
        {isTurba && (
          <dl className='grid grid-cols-2 gap-2 rounded-md bg-muted/40 px-3 py-2 tabular-nums'>
            <div>
              <dt className='text-xs text-foreground/80'>Capaian</dt>
              <dd className='text-sm font-semibold'>{capaian}</dd>
            </div>
            <div>
              <dt className='text-xs text-foreground/80'>Persentase</dt>
              <dd className='text-sm font-medium'>{pctDisplay}</dd>
            </div>
          </dl>
        )}
        <label className='flex flex-col gap-1'>
          <span className='text-xs text-muted-foreground'>{notesLabel}</span>
          {notesInput}
        </label>
      </div>
    )
  }

  return (
    <TableRow>
      <TableCell className={cn('border-b', isTurba && 'whitespace-normal')}>
        <div className='flex items-center gap-2'>
          {rowLabel}
          {disabled && (
            <Lock
              className='h-3 w-3 text-muted-foreground'
              aria-label={editability.reason}
            />
          )}
        </div>
        {disabled && editability.reason && (
          <div className='text-xs text-muted-foreground'>
            {editability.reason}
          </div>
        )}
      </TableCell>
      <TableCell className='border-b text-right'>{sensusInput}</TableCell>
      <TableCell className='border-b text-right'>{countInput}</TableCell>
      {isTurba && (
        <TableCell className='border-b text-right font-semibold tabular-nums'>
          {capaian}
        </TableCell>
      )}
      <TableCell
        className={cn(
          'border-b text-right tabular-nums',
          isTurba ? 'text-foreground/80' : 'text-muted-foreground'
        )}
      >
        {pctDisplay}
      </TableCell>
      <TableCell className='border-b'>{notesInput}</TableCell>
    </TableRow>
  )
}
