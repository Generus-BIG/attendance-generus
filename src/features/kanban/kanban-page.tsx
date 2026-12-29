import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search as SearchIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Main } from '@/components/layout/main'
import { isPlanningConflict } from '@/features/absensi-planning/errors'
import { PlanningHeader } from '@/features/absensi-planning/planning-header'
import { usePlanningUserId } from '@/features/absensi-planning/use-planning-user-id'
import { useSheetFocus } from '@/features/absensi-planning/use-sheet-focus'
import { CardEditor } from './components/card-editor'
import {
  KanbanBoard,
  type KanbanBoardLabels,
  type KanbanCard as BoardCard,
} from './components/kanban-board'
import {
  kanbanColumns,
  kanbanLabels,
  kanbanStatus,
  placeKanbanCard,
  type KanbanCard,
  type KanbanLabelKey,
  type KanbanStatus,
} from './kanban-model'
import {
  deleteKanbanCard,
  listKanbanCards,
  moveKanbanCard,
  saveKanbanCard,
} from './kanban-service'

const boardLabels: Partial<KanbanBoardLabels> = {
  board: 'Kanban board',
  instructions:
    'Press Enter to open a card. To move it, press Space, use the arrow keys, then press Space to drop. Escape cancels.',
  empty: 'No cards yet',
}

const columns = kanbanColumns.map((column) => ({
  ...column,
  color:
    column.id === 'in_progress' ? 'var(--primary)' : 'var(--muted-foreground)',
}))

type BoardItem = BoardCard & { record: KanbanCard }
type Editor =
  | { mode: 'create'; id: string; status: KanbanStatus }
  | { mode: 'edit'; card: KanbanCard }

export function KanbanPage() {
  const userId = usePlanningUserId()
  return userId ? <KanbanWorkspace key={userId} userId={userId} /> : null
}

function KanbanWorkspace({ userId }: { userId: string }) {
  const [search, setSearch] = useState('')
  const [label, setLabel] = useState<KanbanLabelKey | 'all'>('all')
  const [editor, setEditor] = useState<Editor | null>(null)
  const sheetFocus = useSheetFocus()
  const queryClient = useQueryClient()
  const queryKey = ['absensi', 'kanban', userId] as const
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => listKanbanCards(signal),
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey })
  const notifyError = (error: unknown, message: string) => {
    toast.error(
      isPlanningConflict(error)
        ? 'This card changed. Reopen it to load the latest version.'
        : message
    )
  }

  const save = useMutation({
    mutationFn: saveKanbanCard,
    onSuccess: () => {
      setEditor(null)
      toast.success('Card saved.')
    },
    onError: (error) =>
      notifyError(error, 'Could not save the card. Try again.'),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: deleteKanbanCard,
    onSuccess: () => {
      setEditor(null)
      toast.success('Card deleted.')
    },
    onError: (error) =>
      notifyError(error, 'Could not delete the card. Try again.'),
    onSettled: refresh,
  })
  const move = useMutation({
    mutationFn: moveKanbanCard,
    onMutate: async (movement) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<readonly KanbanCard[]>(queryKey)
      if (previous)
        queryClient.setQueryData(queryKey, placeKanbanCard(previous, movement))
      return previous
    },
    onSuccess: (_, movement) => {
      queryClient.setQueryData<readonly KanbanCard[]>(queryKey, (cards) =>
        cards?.map((card) =>
          card.id === movement.id && card.revision === movement.revision
            ? { ...card, revision: movement.revision + 1 }
            : card
        )
      )
      setEditor((current) => {
        if (current?.mode !== 'edit' || current.card.id !== movement.id)
          return current
        return {
          ...current,
          card: {
            ...current.card,
            status: movement.status,
            revision: movement.revision + 1,
          },
        }
      })
    },
    onError: (error, _, previous) => {
      if (previous) queryClient.setQueryData(queryKey, previous)
      notifyError(
        error,
        'Could not move the card. The saved order was restored.'
      )
    },
    onSettled: refresh,
  })

  const busy = save.isPending || move.isPending || remove.isPending
  const createCard = (status: KanbanStatus) => {
    sheetFocus.remember()
    setEditor({ mode: 'create', id: crypto.randomUUID(), status })
  }
  const needle = search.trim().toLocaleLowerCase('en-GB')
  const visibleCards: BoardItem[] = (query.data ?? [])
    .filter(
      (card) =>
        (label === 'all' || card.labels.includes(label)) &&
        (!needle ||
          card.title.toLocaleLowerCase('en-GB').includes(needle) ||
          card.notes?.toLocaleLowerCase('en-GB').includes(needle))
    )
    .map((card) => ({
      id: card.id,
      column: card.status,
      title: card.title,
      description: card.notes ?? undefined,
      labels: card.labels.map((key) => ({
        name: kanbanLabels[key],
        color: 'var(--muted-foreground)',
      })),
      due: card.due_on ?? undefined,
      priority: card.priority ?? undefined,
      record: card,
    }))
  const openCard = editor?.mode === 'edit' ? editor.card : undefined

  return (
    <>
      <PlanningHeader />
      <Main fluid lang='en' className='min-w-0 space-y-5'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <h1 className='text-2xl font-bold tracking-tight'>Kanban</h1>
          <Button
            className='min-h-11'
            onClick={() => createCard('inbox')}
            disabled={busy}
          >
            <Plus aria-hidden='true' /> Add card
          </Button>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative min-w-0 flex-1 sm:max-w-xs'>
            <Label htmlFor='kanban-search' className='sr-only'>
              Search cards
            </Label>
            <SearchIcon
              aria-hidden='true'
              className='pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
            />
            <Input
              id='kanban-search'
              placeholder='Search cards'
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className='h-11 ps-9 text-base'
            />
          </div>
          <Select
            value={label}
            onValueChange={(value) => setLabel(value as KanbanLabelKey | 'all')}
          >
            <SelectTrigger aria-label='Filter by label' className='min-h-11'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All labels</SelectItem>
              {Object.entries(kanbanLabels).map(([key, title]) => (
                <SelectItem key={key} value={key}>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {query.isError && (
          <div
            role='alert'
            className='flex flex-wrap items-center gap-3 text-sm'
          >
            <span>Could not load cards.</span>
            <Button
              variant='outline'
              className='min-h-11'
              onClick={() => void query.refetch()}
            >
              Retry
            </Button>
          </div>
        )}
        {query.isPending ? (
          <div
            aria-label='Loading cards'
            aria-busy='true'
            className='flex gap-3 overflow-hidden'
          >
            {columns.map((column) => (
              <Skeleton key={column.id} className='h-56 min-w-60 flex-1' />
            ))}
          </div>
        ) : (
          <KanbanBoard
            columns={columns}
            columnWidth={240}
            cards={visibleCards}
            locale='en-GB'
            labels={boardLabels}
            aria-busy={move.isPending}
            canMove={() => !busy}
            onAddCard={(column) => {
              const status = kanbanStatus.safeParse(column.id)
              if (status.success && !busy) createCard(status.data)
            }}
            onCardClick={({ record }) => {
              if (busy) return
              sheetFocus.remember()
              setEditor({ mode: 'edit', card: record })
            }}
            onMove={({ record }, _from, destination, index) => {
              const status = kanbanStatus.safeParse(destination)
              if (!status.success || busy) return
              const neighbor = visibleCards.filter(
                (item) => item.column === status.data && item.id !== record.id
              )[index]
              move.mutate({
                id: record.id,
                revision: record.revision,
                status: status.data,
                beforeId: neighbor?.id,
              })
            }}
          />
        )}
      </Main>
      {editor && (
        <CardEditor
          key={openCard?.id ?? 'new-card'}
          card={openCard}
          status={editor.mode === 'create' ? editor.status : editor.card.status}
          busy={busy}
          deleting={remove.isPending}
          onClose={() => setEditor(null)}
          onRestoreFocus={sheetFocus.restore}
          onSave={(values) =>
            save.mutate(
              editor.mode === 'create'
                ? { id: editor.id, status: editor.status, values }
                : {
                    id: editor.card.id,
                    status: editor.card.status,
                    revision: editor.card.revision,
                    values,
                  }
            )
          }
          onDelete={() => {
            if (openCard) remove.mutate(openCard)
          }}
          onMove={(status) => {
            if (openCard)
              move.mutate({
                id: openCard.id,
                revision: openCard.revision,
                status,
              })
          }}
        />
      )}
    </>
  )
}
