import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  linkUnmatchedAttendance,
  searchAttendanceLinkCandidates,
  type AttendanceLinkCandidate,
  type UnmatchedAttendance,
} from '../unmatched-attendance.service'

type LinkAttendanceDialogProps = {
  attendance: UnmatchedAttendance
  onClose: () => void
  onAttendanceChanged: () => void
}

export function LinkAttendanceDialog({
  attendance,
  onClose,
  onAttendanceChanged,
}: LinkAttendanceDialogProps) {
  const [search, setSearch] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [target, setTarget] = useState<AttendanceLinkCandidate | null>(null)
  const isTyping = search.trim() !== searchTerm

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchTerm(search.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [search])

  const candidates = useQuery({
    queryKey: [
      'approvals',
      'unmatched-candidates',
      attendance.form_kelompok_id,
      searchTerm,
    ],
    queryFn: ({ signal }) =>
      searchAttendanceLinkCandidates(
        attendance.form_kelompok_id,
        searchTerm,
        signal
      ),
  })

  const linkMutation = useMutation({
    mutationFn: (participantId: string) =>
      linkUnmatchedAttendance(attendance.id, participantId),
    onSuccess: (linked) => {
      if (linked) toast.success('Attendance linked')
      else
        toast.error(
          'This attendance record or participant is no longer eligible'
        )
      onClose()
      onAttendanceChanged()
    },
    onError: () => toast.error('Could not link attendance. Try again.'),
  })

  const visibleCandidates = isTyping ? [] : (candidates.data ?? [])

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !linkMutation.isPending) onClose()
      }}
    >
      <DialogContent showCloseButton={!linkMutation.isPending}>
        <DialogHeader>
          <DialogTitle>Link attendance</DialogTitle>
          <DialogDescription>
            Select a participant for{' '}
            {attendance.temp_name?.trim() || 'this record'}
            {attendance.form_title ? ` in ${attendance.form_title}` : ''}.
          </DialogDescription>
        </DialogHeader>
        <Command shouldFilter={false} className='border'>
          <CommandInput
            aria-label='Search participants by name'
            placeholder='Search by name'
            value={search}
            maxLength={100}
            disabled={linkMutation.isPending}
            onValueChange={(value) => {
              setSearch(value)
              setTarget(null)
            }}
          />
          <CommandList
            label='Eligible participants'
            className='max-h-[min(40dvh,15rem)]'
          >
            <CommandGroup>
              {visibleCandidates.map((participant) => (
                <CommandItem
                  key={participant.id}
                  value={participant.id}
                  className='min-h-11'
                  disabled={linkMutation.isPending}
                  onSelect={() => setTarget(participant)}
                >
                  <div className='min-w-0 flex-1'>
                    <div className='wrap-break-word'>{participant.name}</div>
                    <div className='text-xs text-muted-foreground'>
                      {[participant.group?.value, participant.category?.value]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  {target?.id === participant.id && (
                    <Check aria-hidden='true' />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        {isTyping || candidates.isPending ? (
          <p role='status' className='text-sm text-muted-foreground'>
            Searching participants…
          </p>
        ) : candidates.isError ? (
          <div
            role='alert'
            className='flex flex-wrap items-center gap-3 text-sm'
          >
            Could not load participants.
            <Button
              variant='outline'
              size='sm'
              onClick={() => void candidates.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : visibleCandidates.length === 0 ? (
          <p role='status' className='text-sm text-muted-foreground'>
            No matching active participants.
          </p>
        ) : null}
        {target && (
          <p role='status' className='text-sm text-muted-foreground'>
            Selected{' '}
            <span className='font-medium text-foreground'>{target.name}</span>
          </p>
        )}
        <DialogFooter>
          <Button
            variant='outline'
            disabled={linkMutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            disabled={!target || linkMutation.isPending}
            onClick={() => target && linkMutation.mutate(target.id)}
          >
            {linkMutation.isPending ? 'Linking…' : 'Link attendance'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
