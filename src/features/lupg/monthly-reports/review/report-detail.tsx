import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  formatMonthLabel,
  isReportMonthAvailable,
} from '../../utils/month-utils'
import { REVIEW_SECTIONS } from './model'
import { type DetailSection, ReportSection } from './report-section'
import { type ReviewGroup } from './use-report-review'

export default function ReportDetail({
  groups,
  group,
  month,
  section,
  editing,
  pendingEdits,
  createPending,
  onGroupChange,
  onCreate,
  onEdit,
  onClose,
}: {
  groups: ReviewGroup[]
  group: ReviewGroup
  month: string
  section: DetailSection
  editing: boolean
  pendingEdits: boolean
  createPending: boolean
  onGroupChange: (groupId: string) => void
  onCreate: () => void
  onEdit: () => void
  onClose: () => void
}) {
  const title =
    REVIEW_SECTIONS.find(({ id }) => id === section)?.label ?? 'Status laporan'
  const locked = group.report?.locked || !isReportMonthAvailable(month)
  const wide =
    section === 'karakter' || section === 'materi' || section === 'dokumentasi'

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent
        className={cn(
          'w-full gap-0 overflow-hidden motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none sm:max-w-3xl md:start-1/2 md:end-auto md:top-1/2 md:bottom-auto md:h-auto md:max-h-[calc(100dvh-3rem)] md:w-[calc(100%-3rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border md:data-[state=closed]:animate-none md:data-[state=open]:animate-none',
          '[&>button:last-child]:grid [&>button:last-child]:size-11 [&>button:last-child]:place-items-center md:[&>button:last-child]:size-8',
          wide
            ? 'md:max-w-6xl'
            : section === 'status'
              ? 'md:max-w-xl'
              : 'md:max-w-4xl'
        )}
      >
        <SheetHeader className='gap-3 border-b p-4 pe-16 sm:p-6 sm:pe-16'>
          <div>
            <SheetTitle className='text-lg'>{title}</SheetTitle>
            <SheetDescription>
              {group.name} · {formatMonthLabel(month)}
            </SheetDescription>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <Select value={group.id} onValueChange={onGroupChange}>
              <SelectTrigger className='w-44' aria-label='Kelompok'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {groups.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {section !== 'status' && group.report && !locked && !editing && (
              <Button type='button' variant='outline' onClick={onEdit}>
                Edit bagian
              </Button>
            )}
            {section !== 'status' && locked && (
              <span className='text-xs text-muted-foreground'>Terkunci</span>
            )}
          </div>
        </SheetHeader>
        <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6'>
          <ReportSection
            group={group}
            month={month}
            section={section}
            editing={editing}
            pendingEdits={pendingEdits}
            createPending={createPending}
            onCreate={onCreate}
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}
