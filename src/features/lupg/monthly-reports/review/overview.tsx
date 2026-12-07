import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ReportStatusBadge } from '../../components/report-status-badge'
import { REVIEW_SECTIONS, type ReviewSection } from './model'
import { type ReviewGroup } from './use-report-review'

function needsReview(finding: ReviewGroup['findings'][ReviewSection]) {
  return finding.kind === 'warning' || finding.kind === 'required'
}

export function Overview({
  groups,
  onlyFindings,
  editing,
  createPending,
  onOpen,
  onCreate,
}: {
  groups: ReviewGroup[]
  onlyFindings: boolean
  editing: boolean
  createPending: boolean
  onOpen: (group: ReviewGroup, section: ReviewSection | 'status') => void
  onCreate: (groupId: string) => void
}) {
  const sections = REVIEW_SECTIONS.filter(
    ({ id }) =>
      !onlyFindings || groups.some((group) => needsReview(group.findings[id]))
  )

  return (
    <div className='min-w-0 rounded-lg border'>
      <Table
        className='min-w-[49rem] table-fixed sm:min-w-[54rem]'
        aria-label='Ringkasan laporan per kelompok'
      >
        <TableHeader className='bg-muted'>
          <TableRow>
            <TableHead
              scope='col'
              className='sticky start-0 z-10 w-32 bg-muted ps-3 pt-3 align-top sm:w-44 sm:ps-4'
            >
              Bagian
            </TableHead>
            {groups.map((group) => (
              <TableHead
                key={group.id}
                scope='col'
                className='min-w-32 py-3 align-top whitespace-normal'
              >
                <div className='flex flex-col items-start gap-1.5'>
                  <span className='text-sm font-semibold'>{group.name}</span>
                  {group.report ? (
                    <>
                      <ReportStatusBadge
                        status={
                          group.report.status === 'submitted'
                            ? 'submitted'
                            : 'draft'
                        }
                        locked={group.report.locked}
                      />
                      <Button
                        type='button'
                        variant='link'
                        size='sm'
                        className='h-auto px-0 text-xs text-foreground max-md:min-h-9'
                        aria-label={`Status laporan ${group.name}`}
                        onClick={() => onOpen(group, 'status')}
                      >
                        Kelola status
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className='text-xs text-muted-foreground'>
                        Belum dibuat
                      </span>
                      {editing && (
                        <Button
                          type='button'
                          variant='link'
                          size='sm'
                          className='h-auto px-0 text-xs text-foreground max-md:min-h-9'
                          aria-label={`Buat laporan ${group.name}`}
                          disabled={createPending}
                          onClick={() => onCreate(group.id)}
                        >
                          Buat laporan
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        {sections.length > 0 && (
          <TableBody>
            {sections.map(({ id, label }) => (
              <TableRow key={id}>
                <th
                  scope='row'
                  className={cn(
                    'sticky start-0 z-10 bg-background py-2 ps-3 pe-2 text-start text-sm font-medium wrap-break-word whitespace-normal sm:ps-4',
                    id === 'program' && 'pt-3 align-top'
                  )}
                >
                  {label}
                </th>
                {groups.map((group) => {
                  const finding = group.findings[id]
                  const visible =
                    finding.kind !== 'unavailable' &&
                    (!onlyFindings || needsReview(finding))
                  return (
                    <TableCell
                      key={group.id}
                      className='p-1 align-top whitespace-normal'
                    >
                      {visible ? (
                        <button
                          type='button'
                          className={cn(
                            'group flex min-h-11 w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-start text-sm outline-ring hover:bg-accent focus-visible:outline-2',
                            id === 'program' && finding.missing.length > 0
                              ? 'justify-start'
                              : 'justify-center'
                          )}
                          aria-label={`${label} ${group.name}, ${finding.label}`}
                          aria-describedby={
                            id === 'program' && finding.missing.length > 0
                              ? `missing-programs-${group.id}`
                              : undefined
                          }
                          onClick={() => onOpen(group, id)}
                        >
                          <span className='flex items-center gap-1'>
                            <span
                              className={cn(
                                (finding.kind === 'info' ||
                                  finding.kind === 'unavailable') &&
                                  'text-muted-foreground',
                                finding.kind === 'required' &&
                                  'font-medium text-destructive',
                                finding.kind === 'warning' &&
                                  'font-medium text-amber-800 dark:text-amber-300'
                              )}
                            >
                              {finding.label}
                            </span>
                            <ArrowUpRight
                              aria-hidden='true'
                              className='size-3 shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                            />
                          </span>
                          {id === 'program' && finding.missing.length > 0 ? (
                            <span
                              id={`missing-programs-${group.id}`}
                              className='mt-1 grid min-w-0 gap-0.5 text-xs leading-snug text-foreground/80'
                            >
                              {finding.missing.map((label, index) => (
                                <span
                                  key={`${index}-${label}`}
                                  className='relative ps-2.5 wrap-break-word before:absolute before:start-0 before:top-[0.55em] before:size-1 before:rounded-full before:bg-current'
                                >
                                  {label}
                                </span>
                              ))}
                            </span>
                          ) : (
                            finding.missing.length > 0 && (
                              <span className='line-clamp-2 text-xs wrap-break-word text-muted-foreground'>
                                {finding.missing.slice(0, 2).join(', ')}
                                {finding.missing.length > 2 &&
                                  ` +${finding.missing.length - 2}`}
                              </span>
                            )
                          )}
                        </button>
                      ) : (
                        <span className='block px-2 py-3 text-sm text-muted-foreground'>
                          —
                        </span>
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        )}
      </Table>
      {sections.length === 0 && (
        <p className='border-t px-4 py-6 text-sm text-muted-foreground'>
          {groups.some((group) => !group.report)
            ? 'Periksa kelompok yang laporannya belum dibuat.'
            : 'Semua isian yang dipantau sudah terisi.'}
        </p>
      )}
    </div>
  )
}
