import { useState } from 'react'
import { format } from 'date-fns'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { id as idLocale } from 'date-fns/locale'
import { Link2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  deleteUnmatchedAttendance,
  listUnmatchedAttendance,
  type UnmatchedAttendance,
} from '../unmatched-attendance.service'
import { LinkAttendanceDialog } from './link-attendance-dialog'

const queueKey = ['approvals', 'unmatched'] as const

export function UnmatchedAttendanceTab() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)
  const [linkTarget, setLinkTarget] = useState<UnmatchedAttendance | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<UnmatchedAttendance | null>(
    null
  )

  const queue = useQuery({
    queryKey: [...queueKey, page],
    queryFn: ({ signal }) => listUnmatchedAttendance(page, signal),
  })

  const refreshAfterReview = () => {
    if (page > 0 && queue.data?.rows.length === 1) setPage(page - 1)
    void queryClient.invalidateQueries({ queryKey: queueKey })
    void queryClient.invalidateQueries({ queryKey: ['attendance_list'] })
  }

  const deleteMutation = useMutation({
    mutationFn: deleteUnmatchedAttendance,
    onSuccess: (deleted) => {
      setDeleteTarget(null)
      if (deleted) toast.success('Attendance deleted')
      else
        toast.error(
          'This attendance record is no longer available in the queue'
        )
      refreshAfterReview()
    },
    onError: () => toast.error('Could not delete attendance. Try again.'),
  })

  const rows = queue.data?.rows ?? []

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Unmatched Attendance</CardTitle>
        </CardHeader>
        <CardContent className='space-y-4'>
          {queue.isError ? (
            <div
              role='alert'
              className='flex flex-wrap items-center gap-3 text-sm'
            >
              Could not load unmatched attendance.
              <Button
                variant='outline'
                size='sm'
                onClick={() => void queue.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : queue.isPending ? (
            <p role='status' className='py-6 text-sm text-muted-foreground'>
              Loading unmatched attendance…
            </p>
          ) : rows.length === 0 ? (
            <p role='status' className='py-6 text-sm text-muted-foreground'>
              {page === 0
                ? 'No unmatched attendance to review.'
                : 'No records on this page.'}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Temporary name</TableHead>
                  <TableHead>Group</TableHead>
                  <TableHead>Form</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className='text-right'>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((attendance) => {
                  const name =
                    attendance.temp_name?.trim() || 'Unnamed participant'
                  return (
                    <TableRow key={attendance.id}>
                      <TableCell className='whitespace-nowrap'>
                        {attendance.timestamp
                          ? format(
                              new Date(attendance.timestamp),
                              'dd MMM yyyy',
                              { locale: idLocale }
                            )
                          : '—'}
                      </TableCell>
                      <TableCell className='font-medium'>{name}</TableCell>
                      <TableCell>{attendance.temp_group || '—'}</TableCell>
                      <TableCell>{attendance.form_title || '—'}</TableCell>
                      <TableCell>
                        <Badge variant='outline'>
                          {attendance.status === 'HADIR'
                            ? 'Present'
                            : 'Excused'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className='flex justify-end gap-1'>
                          <Button
                            size='icon'
                            variant='ghost'
                            className='size-11'
                            onClick={() => setLinkTarget(attendance)}
                            title='Link to participant'
                            aria-label={`Link attendance for ${name}`}
                          >
                            <Link2 />
                          </Button>
                          <Button
                            size='icon'
                            variant='ghost'
                            className='size-11 text-destructive hover:text-destructive'
                            onClick={() => setDeleteTarget(attendance)}
                            title='Delete attendance'
                            aria-label={`Delete attendance for ${name}`}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}

          {(page > 0 || queue.data?.hasNext) && (
            <nav
              aria-label='Unmatched attendance pages'
              className='flex flex-wrap items-center justify-end gap-2'
            >
              <span
                className='mr-2 text-sm text-muted-foreground'
                aria-live='polite'
              >
                Page {page + 1}
              </span>
              <Button
                variant='outline'
                size='sm'
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant='outline'
                size='sm'
                disabled={!queue.data?.hasNext}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </CardContent>
      </Card>

      {linkTarget && (
        <LinkAttendanceDialog
          attendance={linkTarget}
          onClose={() => setLinkTarget(null)}
          onAttendanceChanged={refreshAfterReview}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open && !deleteMutation.isPending) setDeleteTarget(null)
          }}
          title='Delete attendance?'
          desc={
            <p>
              Permanently delete the attendance record for{' '}
              <strong>
                {deleteTarget.temp_name?.trim() || 'an unnamed participant'}
              </strong>
              {deleteTarget.form_title ? ` in ${deleteTarget.form_title}` : ''}
              {deleteTarget.timestamp
                ? ` on ${format(new Date(deleteTarget.timestamp), 'dd MMM yyyy', { locale: idLocale })}`
                : ''}
              .
            </p>
          }
          confirmText='Delete attendance'
          destructive
          isLoading={deleteMutation.isPending}
          handleConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        />
      )}
    </>
  )
}
