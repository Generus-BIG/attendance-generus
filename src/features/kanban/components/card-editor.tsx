import { useState, type FormEvent } from 'react'
import { ArrowRightLeft, ExternalLink, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  kanbanCardForm,
  kanbanColumns,
  kanbanLabels,
  kanbanPriorities,
  type KanbanCard,
  type KanbanCardForm,
  type KanbanStatus,
} from '../kanban-model'

type CardEditorProps = {
  card?: KanbanCard
  status: KanbanStatus
  busy: boolean
  deleting: boolean
  onClose: () => void
  onRestoreFocus: (event: Event) => void
  onSave: (values: KanbanCardForm) => void
  onMove: (status: KanbanStatus) => void
  onDelete: () => void
}

export function CardEditor({
  card,
  status,
  busy,
  deleting,
  onClose,
  onRestoreFocus,
  onSave,
  onMove,
  onDelete,
}: CardEditorProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const columnTitle = kanbanColumns.find(
    (column) => column.id === status
  )?.title

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    const form = new FormData(event.currentTarget)
    const result = kanbanCardForm.safeParse({
      title: form.get('title'),
      notes: form.get('notes'),
      due_on: form.get('due_on'),
      reference_url: form.get('reference_url'),
      priority: form.get('priority'),
      labels: form.getAll('labels'),
    })
    if (!result.success) {
      setErrors(result.error.issues.map((issue) => issue.message))
      return
    }
    setErrors([])
    onSave(result.data)
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <SheetContent
        lang='en'
        onCloseAutoFocus={onRestoreFocus}
        className='w-full gap-0 sm:max-w-lg [&>button]:end-2 [&>button]:top-2 [&>button]:grid [&>button]:size-11 [&>button]:place-items-center'
      >
        <SheetHeader className='border-b pe-16'>
          <SheetTitle>{card ? 'Edit card' : 'Add card'}</SheetTitle>
          <SheetDescription>{columnTitle}</SheetDescription>
        </SheetHeader>
        <form
          id='kanban-card-form'
          onSubmit={submit}
          className='min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6'
        >
          <fieldset disabled={busy} className='grid gap-5'>
            <div className='grid gap-2'>
              <Label htmlFor='kanban-title'>Title</Label>
              <Input
                id='kanban-title'
                name='title'
                defaultValue={card?.title}
                required
                className='h-11 text-base'
              />
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='kanban-notes'>Notes</Label>
              <Textarea
                id='kanban-notes'
                name='notes'
                defaultValue={card?.notes ?? ''}
                rows={5}
                className='text-base'
              />
            </div>
            <fieldset>
              <legend className='mb-2 text-sm font-medium'>Label</legend>
              <div className='grid grid-cols-2 gap-x-2'>
                {Object.entries(kanbanLabels).map(([key, title]) => (
                  <Label
                    key={key}
                    className='min-h-11 cursor-pointer gap-2 leading-normal'
                  >
                    <Checkbox
                      name='labels'
                      value={key}
                      defaultChecked={card?.labels.some(
                        (label) => label === key
                      )}
                    />
                    {title}
                  </Label>
                ))}
              </div>
            </fieldset>
            <div className='grid gap-4 min-[400px]:grid-cols-2'>
              <div className='grid min-w-0 gap-2'>
                <Label htmlFor='kanban-priority'>Priority</Label>
                <Select
                  name='priority'
                  defaultValue={card?.priority ?? 'none'}
                  disabled={busy}
                >
                  <SelectTrigger
                    id='kanban-priority'
                    className='min-h-11 w-full'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='none'>No priority</SelectItem>
                    {Object.entries(kanbanPriorities).map(([key, title]) => (
                      <SelectItem key={key} value={key}>
                        {title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='grid min-w-0 gap-2'>
                <Label htmlFor='kanban-due'>Due date</Label>
                <Input
                  id='kanban-due'
                  name='due_on'
                  type='date'
                  defaultValue={card?.due_on ?? ''}
                  className='h-11 text-base'
                />
              </div>
            </div>
            <div className='grid gap-2'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <Label htmlFor='kanban-link'>Reference link</Label>
                {card?.reference_url && (
                  <a
                    href={card.reference_url}
                    target='_blank'
                    rel='noreferrer'
                    className='inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline'
                  >
                    Open link{' '}
                    <ExternalLink aria-hidden='true' className='size-3.5' />
                  </a>
                )}
              </div>
              <Input
                id='kanban-link'
                name='reference_url'
                type='url'
                defaultValue={card?.reference_url ?? ''}
                className='h-11 text-base'
              />
            </div>
            {errors.length > 0 && (
              <p role='alert' className='text-sm text-destructive'>
                {errors.join(' ')}
              </p>
            )}
          </fieldset>
        </form>
        <SheetFooter className='flex-row flex-wrap items-center justify-end gap-2 border-t pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6'>
          {card && (
            <>
              <Button
                type='button'
                variant='ghost'
                className='size-11 text-destructive hover:text-destructive'
                aria-label='Delete card'
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                <Trash2 aria-hidden='true' />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type='button'
                    variant='outline'
                    className='min-h-11'
                    disabled={busy}
                  >
                    <ArrowRightLeft aria-hidden='true' /> Move
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end'>
                  {kanbanColumns
                    .filter((column) => column.id !== status)
                    .map((column) => (
                      <DropdownMenuItem
                        key={column.id}
                        onSelect={() => onMove(column.id)}
                      >
                        {column.title}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
          <Button
            type='submit'
            form='kanban-card-form'
            className='min-h-11'
            disabled={busy}
          >
            Save
          </Button>
        </SheetFooter>
      </SheetContent>
      {card && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title='Delete card?'
          desc={`“${card.title}” will be deleted from the shared board.`}
          cancelBtnText='Cancel'
          confirmText='Delete card'
          handleConfirm={onDelete}
          isLoading={deleting}
          destructive
        />
      )}
    </Sheet>
  )
}
