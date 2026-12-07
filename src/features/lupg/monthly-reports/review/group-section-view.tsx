import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { type GroupSection } from './model'
import { ReportSection } from './report-section'
import { type ReviewGroup } from './use-report-review'

export default function GroupSectionView({
  groups,
  selectedGroup,
  section,
  month,
  editing,
  createPending,
  onGroupChange,
  onCreate,
}: {
  groups: ReviewGroup[]
  selectedGroup?: string
  section: GroupSection
  month: string
  editing: boolean
  createPending: boolean
  onGroupChange: (groupId: string) => void
  onCreate: (groupId: string) => void
}) {
  const group =
    groups.find(({ id }) => id === selectedGroup) ??
    groups.find((entry) => entry.report) ??
    groups[0]
  if (!group) return null

  return (
    <div className='min-w-0 space-y-4'>
      <div
        role='group'
        aria-label='Kelompok laporan'
        className='grid grid-cols-[repeat(auto-fit,minmax(6.75rem,1fr))] gap-2'
      >
        {groups.map((entry) => {
          const selected = entry.id === group.id
          const finding = entry.findings[section]
          return (
            <Button
              key={entry.id}
              type='button'
              variant={selected ? 'secondary' : 'outline'}
              className={cn(
                'h-auto min-h-12 min-w-0 flex-col items-start gap-0.5 px-3 py-2 text-start leading-tight whitespace-normal',
                selected && 'border border-border'
              )}
              aria-pressed={selected}
              onClick={() => onGroupChange(entry.id)}
            >
              <span className='font-semibold wrap-break-word'>
                {entry.name}
              </span>
              <span
                className={cn(
                  'text-xs font-normal wrap-break-word',
                  finding.kind === 'required'
                    ? 'text-destructive'
                    : finding.kind === 'warning'
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-muted-foreground'
                )}
              >
                {finding.label}
              </span>
            </Button>
          )
        })}
      </div>
      <ReportSection
        key={`${group.id}:${section}`}
        group={group}
        month={month}
        section={section}
        editing={editing}
        createPending={createPending}
        onCreate={() => onCreate(group.id)}
      />
    </div>
  )
}
